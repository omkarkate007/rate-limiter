import { test } from "node:test";
import { RateLimiter } from "./rate_limiter.js";
import assert from "node:assert/strict";

function assertDecision(
  actualDecision,
  allowed,
  remaining,
  minimumResetMs,
  maximumResetMs,
) {
  assert.equal(actualDecision.allowed, allowed);
  assert.equal(actualDecision.remaining, remaining);
  assert.ok(Number.isSafeInteger(actualDecision.remaining));
  assert.ok(
    Number.isInteger(actualDecision.resetAfterMs) &&
      Number.isFinite(actualDecision.resetAfterMs),
  );
  assert.ok(
    actualDecision.resetAfterMs >= minimumResetMs &&
      actualDecision.resetAfterMs <= maximumResetMs,
    `reset ${actualDecision.resetAfterMs} outside [${minimumResetMs},${maximumResetMs}]`,
  );
}
function assertStatistics(
  limiter,
  strategy,
  totalAllowed,
  totalRejected,
  activeKeys,
) {
  assert.deepEqual(limiter.stats(), {
    strategy,
    totalAllowed,
    totalRejected,
    activeKeys,
  });
}
test("Allows requests up to the sliding-window limit, then rejects the next one.", () => {
  const limiter = new RateLimiter("policy_a");
  const firstDecision = limiter.check("alice", "/v1/chat", 2, 500, 0, 0);
  const secondDecision = limiter.check("alice", "/v1/chat", 2, 500, 0, 0);
  const thirdDecision = limiter.check("alice", "/v1/chat", 2, 500, 0, 0);
  assertDecision(firstDecision, true, 1, 1, 500);
  assertDecision(secondDecision, true, 0, 1, 500);
  assertDecision(thirdDecision, false, 0, 1, 500);
});
test("Allows an initial token-bucket burst up to capacity, then rejects.", () => {
  const limiter = new RateLimiter("policy_b");
  const firstDecision = limiter.check("alice", "/v1/chat", 0, 0, 3, 0.5);
  const secondDecision = limiter.check("alice", "/v1/chat", 0, 0, 3, 0.5);
  const thirdDecision = limiter.check("alice", "/v1/chat", 0, 0, 3, 0.5);
  const fourthDecision = limiter.check("alice", "/v1/chat", 0, 0, 3, 0.5);
  assertDecision(firstDecision, true, 2, 0, 0);
  assertDecision(secondDecision, true, 1, 0, 0);
  assertDecision(thirdDecision, true, 0, 0, 0);
  assertDecision(fourthDecision, false, 0, 1700, 2000);
});
test("Keeps state separate for different clients.", () => {
  const limiter = new RateLimiter("policy_a");
  limiter.check("alice", "/v1/chat", 1, 500, 0, 0);
  const secondDecision = limiter.check("alice", "/v1/chat", 1, 500, 0, 0);
  const thirdDecision = limiter.check("bob", "/v1/chat", 1, 500, 0, 0);
  assertDecision(secondDecision, false, 0, 1, 500);
  assertDecision(thirdDecision, true, 0, 1, 500);
});
test("Keeps state separate for different endpoints.", () => {
  const limiter = new RateLimiter("policy_b");
  limiter.check("alice", "/v1/chat", 2, 500, 1, 0);
  const secondDecision = limiter.check("alice", "/v1/chat", 2, 500, 1, 0);
  const thirdDecision = limiter.check("alice", "/v1/complete", 2, 500, 1, 0);
  assertDecision(secondDecision, false, 0, 0, 9223372036854775807);
  assertDecision(thirdDecision, true, 0, 0, 0);
});
test("Reports accurate acceptance, rejection and active-key totals for policy_a.", () => {
  const limiter = new RateLimiter("policy_a");
  assertStatistics(limiter, "policy_a", 0, 0, 0);
  limiter.check("alice", "/v1/chat", 2, 500, 2, 0);
  limiter.check("alice", "/v1/chat", 2, 500, 2, 0);
  limiter.check("alice", "/v1/chat", 2, 500, 2, 0);
  limiter.check("bob", "/v1/chat", 2, 500, 2, 0);
  assertStatistics(limiter, "policy_a", 3, 1, 2);
});
test("Reports accurate acceptance, rejection and active-key totals for policy_b.", () => {
  const limiter = new RateLimiter("policy_b");
  assertStatistics(limiter, "policy_b", 0, 0, 0);
  limiter.check("alice", "/v1/chat", 2, 500, 2, 0);
  limiter.check("alice", "/v1/chat", 2, 500, 2, 0);
  limiter.check("alice", "/v1/chat", 2, 500, 2, 0);
  limiter.check("bob", "/v1/chat", 2, 500, 2, 0);
  assertStatistics(limiter, "policy_b", 3, 1, 2);
});
