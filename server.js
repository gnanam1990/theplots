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

http
  .createServer((req, res) => {
    let rel;
    try {
      rel = decodeURIComponent(new URL(req.url, "http://x").pathname);
    } catch {
      return send(res, 400, "bad request", TYPES[".txt"]);
    }
    if (rel.endsWith("/")) rel += "index.html";

    const file = path.join(ROOT, path.normalize(rel));
    if (!file.startsWith(ROOT)) return send(res, 403, "forbidden", TYPES[".txt"]);

    fs.readFile(file, (err, buf) => {
      if (err) {
        return fs.readFile(path.join(ROOT, "index.html"), (e2, fallback) =>
          e2
            ? send(res, 404, "not found", TYPES[".txt"])
            : send(res, 404, fallback, TYPES[".html"])
        );
      }
      const ext = path.extname(file).toLowerCase();
      const cache =
        ext === ".html" ? "no-cache" : "public, max-age=604800";
      send(res, 200, buf, TYPES[ext] || "application/octet-stream", cache);
    });
  })
  .listen(PORT, () => console.log("the grounds are open on :" + PORT));
