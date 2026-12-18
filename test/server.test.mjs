import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const PORT = 3000 + Math.floor(Math.random() * 2000) + 2000;
const BASE = `http://127.0.0.1:${PORT}`;
let server;

before(async () => {
  const env = { ...process.env, PORT: String(PORT), GENERATION_MODE: "", THESYS_API_KEY: "", MODEL_NAME: "" };
  server = spawn(process.execPath, [fileURLToPath(new URL("../server.js", import.meta.url))], { env, stdio: "ignore" });
  for (let i = 0; i < 80; i += 1) {
    try {
      await fetch(`${BASE}/`);
      return;
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  }
  throw new Error("server did not start");
});

after(() => server?.kill());

const ask = (body, headers = { "content-type": "application/json" }) => fetch(`${BASE}/ask`, { method: "POST", headers, body });

test("POST /ask answers in replay mode by default", async () => {
  const response = await ask(JSON.stringify({ question: "How did LUNA die?" }));
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("x-mode"), "replay");
  assert.match(response.headers.get("cache-control") ?? "", /no-store/);
  const body = await response.json();
  assert.equal(body.mode, "replay");
  assert.match(body.program, /Tombstone\("luna"/);
  assert.equal(body.facts.graves.luna.ticker, "LUNA");
});

test("POST /ask refuses bad input without crashing", async () => {
  assert.equal((await ask("{not json")).status, 400);
  assert.equal((await ask(JSON.stringify({ question: "" }))).status, 400);
  assert.equal((await ask(JSON.stringify({ question: "x".repeat(501) }))).status, 400);
  assert.equal((await ask(JSON.stringify({ question: "x" }), { "content-type": "text/plain" })).status, 415);
  assert.equal((await ask("x".repeat(5000))).status, 413);
  assert.equal((await fetch(`${BASE}/ask`)).status, 405);
});

test("the static grounds still serve as before", async () => {
  assert.equal((await fetch(`${BASE}/`)).status, 200);
  assert.equal((await fetch(`${BASE}/definitely-not-here`)).status, 404);
  assert.equal((await fetch(`${BASE}/data/graves.json`)).status, 404);
});
