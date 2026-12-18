import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const { createLimiter } = createRequire(import.meta.url)("../rate-limit.js");

test("a client gets its quota per window, then is refused", () => {
  const limiter = createLimiter({ windowMs: 1000, limit: 3, maxClients: 10 });
  const results = [0, 1, 2, 3].map((i) => limiter.limited("a", 100 + i));
  assert.deepEqual(results, [false, false, false, true]);
  assert.equal(limiter.limited("b", 104), false, "another client has its own bucket");
  assert.equal(limiter.limited("a", 1200), false, "the window rolls on");
});

test("refused requests do not grow the history a client keeps", () => {
  const limiter = createLimiter({ windowMs: 60_000, limit: 20, maxClients: 10 });
  for (let i = 0; i < 20_000; i += 1) limiter.limited("flood", 1000 + i);
  assert.ok(limiter.limited("flood", 30_000));
  assert.ok(limiter.historyOf("flood") <= 21, `kept ${limiter.historyOf("flood")} timestamps`);
});

test("the number of tracked clients is bounded, oldest out first", () => {
  const limiter = createLimiter({ windowMs: 60_000, limit: 1, maxClients: 2 });
  ["a", "b", "c"].forEach((key) => limiter.limited(key, 1));
  assert.equal(limiter.historyOf("a"), 0);
  assert.equal(limiter.historyOf("c"), 1);
});
