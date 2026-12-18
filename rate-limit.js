// A per-client rolling-window limiter for POST /ask. CommonJS, like server.js.
// Each client keeps at most limit + 1 timestamps, so refused requests cannot grow its
// history or the work each request does, and at most maxClients clients are tracked.

function createLimiter({ windowMs, limit, maxClients }) {
  const hits = new Map();
  return {
    /** True when this request is over the client's quota for the window. */
    limited(key, now) {
      const recent = (hits.get(key) || []).filter((t) => now - t < windowMs);
      recent.push(now);
      if (recent.length > limit + 1) recent.splice(0, recent.length - (limit + 1));
      hits.delete(key);
      hits.set(key, recent);
      if (hits.size > maxClients) hits.delete(hits.keys().next().value);
      return recent.length > limit;
    },
    /** How many timestamps a client holds; for tests. */
    historyOf(key) {
      return (hits.get(key) || []).length;
    }
  };
}

module.exports = { createLimiter };
