
# Q1: In-memory rate limiter for an LLM API gateway

## What you should know

You will need a working knowledge of:

- Rate limiting concepts
- Sliding window
- Token bucket
- Shared state under concurrency
- Synchronous state updates and the event loop

---

## Scenario

You are adding rate limiting to an LLM API gateway. Several clients share endpoints such as `/v1/chat` and `/v1/complete`, so the gateway needs to stop one client from taking all of the available capacity.

The project includes the HTTP server. Implement the `RateLimiter` class in `rate_limiter.js`. The server calls it before accepting a request. The provided Node.js server handles concurrent HTTP requests on one event loop. Keep each `check(...)` call synchronous: it must return a decision directly, without a Promise or `await`. You do not need worker threads or shared memory.

---

## Goal

Build an in-memory limiter with two policies. Configuration decides which policy is active at runtime.

Each check receives three pieces of information:

- `clientId`
- `endpoint`
- policy parameters

It returns the decision and two pieces of client-facing metadata:

- `allowed: boolean`
- `remaining: number`
- `resetAfterMs: number`

## Return contract

`RateLimiter.check(...)` returns:

```js
{ allowed, remaining, resetAfterMs }
```

### allowed

Set `allowed` to `true` when the request can proceed. A rejected request must not consume capacity or appear in the history of accepted requests.

### remaining

Calculate `remaining` after making the current decision.

- If the request is accepted, `remaining` is the number of additional requests that can be accepted immediately for the same `(clientId, endpoint)` before the limiter would reject another request.
- If the request is rejected, `remaining` must be `0`.

Only capacity available right now counts. Do not include capacity that will appear later at `resetAfterMs`.

### resetAfterMs

`resetAfterMs` is a non-negative integer measured in milliseconds. If a calculation produces a fractional millisecond, truncate it toward `0`.

Its meaning changes slightly between the two policies:

- For Policy A, it is the time until the oldest currently counted accepted request is no longer counted.
- For Policy B, it is `0` when the current request is accepted, and otherwise the time until one full token becomes available.

## Policies

### General

- State must be isolated per `(clientId, endpoint)`.
- `remaining` is measured after the current decision.
- Rejected requests must return `remaining = 0`.
- All timer values must be non-negative integers.
- `check(...)` takes no time argument. The time of a request is the moment `check(...)` is called, so read the clock inside the limiter.
- When Policy A is active, `check(...)` receives `limit >= 1` and `windowMs >= 1`; when Policy B is active, it receives `capacity >= 1` and `refillRate >= 0`.

### Policy A

For each `(clientId, endpoint)`, it allows at most `limit` requests in the latest `windowMs` milliseconds.

- Only accepted requests inside the most recent `windowMs` should count.
- Expired requests must be removed before evaluating the current request.
- If the current request is accepted, it becomes part of the counted window.
- `remaining` is `limit - number_of_counted_requests` after the current decision.
- `resetAfterMs` is the time until the oldest currently counted accepted request is no longer counted.

### Policy B

Each `(clientId, endpoint)` gets its own bucket, which starts with `capacity` tokens. Every accepted request spends one token. Tokens are added back continuously at `refillRate` tokens per second, but the bucket can never hold more than `capacity`.

- The budget must refill continuously over elapsed time.
- The internal budget may be fractional. Do not round it before deciding whether to accept or reject a request.
- The budget must never exceed `capacity`.
- Each accepted request consumes exactly 1 unit.
- If the request is accepted, `remaining` is the number of whole tokens left after consuming 1 token.
- If the request is accepted, `resetAfterMs` must be `0`.
- If the request is rejected and `refillRate > 0`, `resetAfterMs` is the truncated integer time until 1 full token becomes available.
- If the request is rejected and `refillRate == 0`, return any non-negative integer for `resetAfterMs`.

## Implementation checklist

The implementation must:

- implement Policy A
- implement Policy B
- track state independently for each `(clientId, endpoint)` pair
- return `{ allowed, remaining, resetAfterMs }` correctly
- preserve compatibility with the existing `server.js`
- keep shared state correct under concurrent requests from the provided server
- maintain correct stats in `stats()`

## Files

- `rate_limiter.js`: your limiter implementation
- `server.js`: the completed HTTP server
- `test_client.test.js`: public unit tests
- `test_client.js`: smoke test against a running server
- `package.json`: package metadata and npm scripts
- `REFLECTION.essay`: your explanation of concurrency and multi-instance deployment

Implement the limiter in `rate_limiter.js` and complete `REFLECTION.essay`. Keep the supplied API and server contract intact. Use the JavaScript / Node.js 24 standard library for your implementation.

All numeric decision fields must contain finite integers. `stats()` returns `{ strategy, totalAllowed, totalRejected, activeKeys }`; its counters start at zero, and `activeKeys` counts tracked `(clientId, endpoint)` pairs.

## Estimated completion time

45 minutes

## Running locally

Run the public unit tests:

```bash
npm test
```

They call `RateLimiter` directly, so you do not need to start a server.

### Optional: HTTP smoke test

Start the server with one policy:

```bash
STRATEGY=policy_a node server.js
# Or:
STRATEGY=policy_b node server.js
```

In a second terminal:

```bash
node test_client.js
```

The server listens on port 8080 by default.

# rate-limiter

