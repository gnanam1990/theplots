const http = require("http");
const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "public");
const PORT = process.env.PORT || 3000;

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".json": "application/json",
  ".txt": "text/plain; charset=utf-8"
};

function send(res, code, body, type, cache) {
  const h = { "Content-Type": type, "X-Content-Type-Options": "nosniff" };
  if (cache) h["Cache-Control"] = cache;
  res.writeHead(code, h);
  res.end(body);
}

// ---- Ask: POST /ask answers one question with an OpenUI program over the curated stones.
// The ask modules are ESM, so this CommonJS server loads them once with dynamic import().

const MAX_BODY_BYTES = 2048;
const MAX_QUESTION_CHARS = 500;
const RATE_WINDOW_MS = 60_000;
const RATE_LIMIT = 20;
const MAX_TRACKED_CLIENTS = 5000;
const MAX_LIVE_IN_FLIGHT = 4;
const LIVE_TIMEOUT_MS = 15_000;
// A cost cap for live mode across all clients: beyond it, answers come from replay.
const MAX_LIVE_PER_MINUTE = 60;

let askReady;
function loadAsk() {
  askReady ??= (async () => {
    const [{ buildGrounds }, { answerQuestion }, { createLiveModel }] = await Promise.all([
      import("./ask/graves.mjs"),
      import("./ask/answer.mjs"),
      import("./ask/live.mjs")
    ]);
    const rows = JSON.parse(fs.readFileSync(path.join(__dirname, "data", "graves.json"), "utf8"));
    return { grounds: buildGrounds(rows), answerQuestion, live: liveModel(createLiveModel) };
  })();
  // A failed load is not cached: the next question tries again.
  askReady.catch(() => {
    askReady = undefined;
  });
  return askReady;
}

/** Live mode only when asked for and fully configured. Replay needs no key. */
function liveModel(createLiveModel) {
  const env = process.env;
  if (env.GENERATION_MODE !== "live" || !env.THESYS_API_KEY || !env.MODEL_NAME) return undefined;
  let model;
  try {
    model = createLiveModel({
      baseUrl: env.MODEL_BASE_URL || "https://api.thesys.dev/v1",
      model: env.MODEL_NAME,
      apiKey: env.THESYS_API_KEY,
      timeoutMs: LIVE_TIMEOUT_MS
    });
  } catch {
    console.warn("ask: live mode is misconfigured; serving replay");
    return undefined;
  }
  let inFlight = 0;
  let recent = [];
  return async (system, user) => {
    const now = Date.now();
    recent = recent.filter((t) => now - t < RATE_WINDOW_MS);
    if (inFlight >= MAX_LIVE_IN_FLIGHT || recent.length >= MAX_LIVE_PER_MINUTE) throw new Error("live model busy");
    recent.push(now);
    inFlight += 1;
    try {
      return await model(system, user);
    } finally {
      inFlight -= 1;
    }
  };
}

const hits = new Map();
/**
 * The client address. X-Forwarded-For is trusted only when TRUST_PROXY=1 says a platform proxy
 * (Railway's edge) sits in front and appends the real address as the rightmost entry.
 * Otherwise any client could pick its own rate-limit bucket.
 */
function clientOf(req) {
  if (process.env.TRUST_PROXY === "1") {
    const forwarded = String(req.headers["x-forwarded-for"] || "").split(",").map((s) => s.trim()).filter(Boolean);
    if (forwarded.length > 0) return forwarded[forwarded.length - 1];
  }
  return req.socket.remoteAddress || "unknown";
}
function limited(req) {
  const now = Date.now();
  const key = clientOf(req);
  const recent = (hits.get(key) || []).filter((t) => now - t < RATE_WINDOW_MS);
  recent.push(now);
  hits.delete(key);
  hits.set(key, recent);
  if (hits.size > MAX_TRACKED_CLIENTS) hits.delete(hits.keys().next().value);
  return recent.length > RATE_LIMIT;
}

function sendJson(res, code, body, extra) {
  res.writeHead(code, {
    "Content-Type": "application/json; charset=utf-8",
    "X-Content-Type-Options": "nosniff",
    "Cache-Control": "no-store",
    ...extra
  });
  res.end(JSON.stringify(body));
}

function handleAsk(req, res) {
  if (req.method !== "POST") return sendJson(res, 405, { error: "use POST" }, { Allow: "POST" });
  if (!/^application\/json\b/i.test(req.headers["content-type"] || "")) return sendJson(res, 415, { error: "send JSON" });
  if (limited(req)) return sendJson(res, 429, { error: "too many questions; wait a minute" }, { "Retry-After": "60" });

  // Answers 413, then closes the connection once the answer is out, so nothing more is read.
  const tooLarge = () => {
    res.on("finish", () => req.destroy());
    sendJson(res, 413, { error: "question is too large" }, { Connection: "close" });
  };
  if (Number(req.headers["content-length"] || 0) > MAX_BODY_BYTES) return tooLarge();

  const chunks = [];
  let size = 0;
  let refused = false;
  req.on("data", (chunk) => {
    size += chunk.length;
    if (refused) return;
    if (size > MAX_BODY_BYTES) {
      refused = true;
      chunks.length = 0;
      tooLarge();
      return;
    }
    chunks.push(chunk);
  });
  req.on("end", async () => {
    if (refused) return;
    let question;
    try {
      question = JSON.parse(Buffer.concat(chunks).toString("utf8")).question;
    } catch {
      return sendJson(res, 400, { error: "send JSON like {\"question\": \"How did LUNA die?\"}" });
    }
    if (typeof question !== "string" || question.trim() === "" || question.length > MAX_QUESTION_CHARS) {
      return sendJson(res, 400, { error: `ask a question of 1 to ${MAX_QUESTION_CHARS} characters` });
    }
    try {
      const ask = await loadAsk();
      const answer = await ask.answerQuestion(question.trim(), { grounds: ask.grounds, live: ask.live });
      sendJson(res, 200, answer, { "X-Mode": answer.mode });
    } catch {
      sendJson(res, 500, { error: "the grounds could not answer" });
    }
  });
}

http
  .createServer((req, res) => {
    if (req.url === "/ask" || req.url.startsWith("/ask?")) return handleAsk(req, res);
    let rel;
    try {
      rel = decodeURIComponent(new URL(req.url, "http://x").pathname);
    } catch {
      return send(res, 400, "bad request", TYPES[".txt"]);
    }
    // fs throws synchronously on a NUL byte, which would take the whole server down.
    if (rel.includes("\0")) return send(res, 400, "bad request", TYPES[".txt"]);
    if (rel.endsWith("/")) rel += "index.html";

    const file = path.join(ROOT, path.normalize(rel));
    if (!file.startsWith(ROOT + path.sep)) return send(res, 403, "forbidden", TYPES[".txt"]);

    fs.readFile(file, (err, buf) => {
      if (err) {
        return fs.readFile(path.join(ROOT, "index.html"), (e2, fallback) =>
          e2
            ? send(res, 404, "not found", TYPES[".txt"])
            : send(res, 404, fallback, TYPES[".html"])
        );
      }
      const ext = path.extname(file).toLowerCase();
      // The Ask bundle keeps a fixed name, so browsers revalidate it like the page.
      const cache =
        ext === ".html" || rel.startsWith("/assets/") ? "no-cache" : "public, max-age=604800";
      send(res, 200, buf, TYPES[ext] || "application/octet-stream", cache);
    });
  })
  .listen(PORT, () => console.log("the grounds are open on :" + PORT));
