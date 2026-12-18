
export class RateLimiter {
  constructor(strategy = "policy_a") {
    if (!["policy_a", "policy_b"].includes(strategy)) {
      throw new RangeError(`Unknown strategy: ${strategy}`);
    }

    this.strategy = strategy;
    this.state = new Map();
    this.totalAllowed = 0;
    this.totalRejected = 0;
  }

  check(clientId, endpoint, limit, windowMs, capacity, refillRate) {
    const result =
      this.strategy === "policy_a"
        ? this.policyA(clientId, endpoint, limit, windowMs)
        : this.policyB(clientId, endpoint, capacity, refillRate);

    if (result.allowed) {
      this.totalAllowed++;
    } else {
      this.totalRejected++;
    }

    return result;
  }

  // Policy A: Sliding Window
  policyA(clientId, endpoint, limit, windowMs) {
    const key = JSON.stringify([clientId, endpoint]);
    const now = Date.now();

    if (!this.state.has(key)) {
      this.state.set(key, []);
    }

    let timestamps = this.state.get(key);

    timestamps = timestamps.filter(
      timestamp => now - timestamp < windowMs
    );

    const allowed = timestamps.length < limit;

    if (allowed) {
      timestamps.push(now);
    }

    this.state.set(key, timestamps);

    const remaining = Math.max(0, limit - timestamps.length);

    const resetAfterMs =
      timestamps.length > 0
        ? Math.max(1, timestamps[0] + windowMs - now)
        : 0;

    return {
      allowed,
      remaining,
      resetAfterMs
    };
  }

  // Policy B: Token Bucket
  policyB(clientId, endpoint, capacity, refillRate) {
    const key = JSON.stringify([clientId, endpoint]);
    const now = Date.now();

    if (!this.state.has(key)) {
      this.state.set(key, {
        tokens: capacity,
        lastRefill: now
      });
    }

    const bucket = this.state.get(key);

    const elapsedSeconds = (now - bucket.lastRefill) / 1000;

    bucket.tokens = Math.min(
      capacity,
      bucket.tokens + elapsedSeconds * refillRate
    );

    bucket.lastRefill = now;

    let allowed = false;

    if (bucket.tokens >= 1) {
      bucket.tokens -= 1;
      allowed = true;
    }

    const remaining = Math.floor(bucket.tokens);

    let resetAfterMs = 0;

    if (!allowed) {
      if (refillRate > 0) {
        resetAfterMs = Math.ceil(
          ((1 - bucket.tokens) / refillRate) * 1000
        );
      } else {
        resetAfterMs = 9223372036854775807;
      }
    }

    this.state.set(key, bucket);

    return {
      allowed,
      remaining,
      resetAfterMs
    };
  }

  // Statistics
  stats() {
    return {
      strategy: this.strategy,
      totalAllowed: this.totalAllowed,
      totalRejected: this.totalRejected,
      activeKeys: this.state.size
    };
  }
}
