import { createServer } from "node:http";
import { pathToFileURL } from "node:url";
import { RateLimiter } from "./rate_limiter.js";

export function createGateway(strategy = "policy_a") {
  const limiter = new RateLimiter(strategy);
  return createServer((request, response) => {
    try {
      const endpoint = new URL(request.url, "http://localhost").pathname;
      if (request.method === "GET" && endpoint === "/stats") {
        const snapshot = limiter.stats();
        response.writeHead(200, { "Content-Type": "application/json" });
        response.end(
          JSON.stringify({
            strategy: snapshot.strategy,
            total_allowed: snapshot.totalAllowed,
            total_rejected: snapshot.totalRejected,
            active_keys: snapshot.activeKeys,
          }),
        );
        return;
      }
      if (
        request.method !== "POST" ||
        !["/v1/chat", "/v1/complete"].includes(endpoint)
      ) {
        response.writeHead(404);
        response.end("Not found");
        return;
      }
      const clientId = request.headers["x-client-id"] || "anonymous";
      const decision = limiter.check(clientId, endpoint, 5, 10_000, 5, 0.5);
      response.writeHead(decision.allowed ? 200 : 429, {
        "Content-Type": "application/json",
        "X-RateLimit-Remaining": String(decision.remaining),
        "X-RateLimit-Reset-Ms": String(decision.resetAfterMs),
        "X-RateLimit-Policy": strategy,
      });
      response.end(
        JSON.stringify(
          decision.allowed
            ? {
                reply: `Hello from ${endpoint}`,
                client: clientId,
                policy: strategy,
              }
            : { error: "Rate limit exceeded" },
        ),
      );
    } catch (error) {
      response.writeHead(500);
      response.end("Request failed");
      console.error(error);
    }
  });
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const strategy = process.env.STRATEGY || "policy_a";
  const port = Number(process.env.PORT || 8080);
  createGateway(strategy).listen(port, "0.0.0.0", () =>
    console.log(
      `Rate limiter listening on http://localhost:${port} (policy=${strategy})`,
    ),
  );
}
