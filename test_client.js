import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

const baseUrl = process.env.BASE_URL || "http://localhost:8080";
const clientId = `smoke-${randomUUID()}`;
for (let i = 0; i < 6; i++) {
  const response = await fetch(`${baseUrl}/v1/chat`, {
    method: "POST",
    headers: { "X-Client-ID": clientId },
    signal: AbortSignal.timeout(5000),
  });
  await response.text();
  assert.equal(response.status, i === 5 ? 429 : 200);
  assert.equal(
    Number(response.headers.get("X-RateLimit-Remaining")),
    Math.max(0, 4 - i),
  );
  assert.ok(response.headers.has("X-RateLimit-Reset-Ms"));
  assert.ok(Number(response.headers.get("X-RateLimit-Reset-Ms")) >= 0);
}
console.log("HTTP smoke test passed");
