import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

/*
 * The token contract: every colour lives in web/src/tokens.css, every text pair meets WCAG 2.2
 * AA (4.5:1) and every control or focus ring meets 3:1. The site is dark only, so there is one
 * scheme to check.
 */
const css = readFileSync(new URL("../web/src/tokens.css", import.meta.url), "utf8");
const tokens = Object.fromEntries([...css.matchAll(/--([a-z0-9-]+):\s*(#[0-9a-f]{6})\s*;/g)].map((m) => [m[1], m[2]]));

function luminance(/** @type {string} */ hex) {
  const [r, g, b] = [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(/** @type {string} */ a, /** @type {string} */ b) {
  const [x, y] = [luminance(tokens[a]), luminance(tokens[b])].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}

/** @param {string[]} fgs @param {string[]} bgs @param {number} min */
function expectPairs(fgs, bgs, min) {
  for (const fg of fgs)
    for (const bg of bgs) {
      assert.ok(tokens[fg] && tokens[bg], `missing token ${tokens[fg] ? bg : fg}`);
      assert.ok(contrast(fg, bg) >= min, `${fg} on ${bg} is ${contrast(fg, bg).toFixed(2)}:1, needs ${min}:1`);
    }
}

const GROUND = ["bg", "bg-field", "surface", "surface-2", "surface-hover"];

test("text and status words on the ground meet 4.5:1", () => {
  expectPairs(["text", "text-muted", "status-negative", "status-unknown", "status-neutral", "accent"], GROUND, 4.5);
});

test("status words and body text on their own tints meet 4.5:1", () => {
  expectPairs(["status-negative", "text"], ["tint-negative"], 4.5);
  expectPairs(["status-unknown", "text"], ["tint-unknown"], 4.5);
  expectPairs(["status-neutral", "text", "text-muted"], ["tint-neutral"], 4.5);
});

test("inscriptions carved on the stone plate meet 4.5:1", () => {
  expectPairs(["groove", "on-stone", "on-stone-muted"], ["stone", "stone-lit"], 4.5);
});

test("button text on the candle meets 4.5:1", () => {
  expectPairs(["on-accent"], ["accent", "accent-hover"], 4.5);
});

test("control borders, the focus ring and the candle meet 3:1 on the ground", () => {
  expectPairs(["line-strong", "focus-ring", "accent"], GROUND, 3);
});

test("no file outside tokens.css carries a raw colour", () => {
  const src = fileURLToPath(new URL("../web/src/", import.meta.url));
  const files = readdirSync(src)
    .filter((name) => /\.(tsx?|css|mjs)$/.test(name) && name !== "tokens.css")
    .map((name) => join(src, name));
  files.push(fileURLToPath(new URL("../public/index.html", import.meta.url)));
  const offenders = files.filter((file) => /#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(/.test(readFileSync(file, "utf8")));
  assert.deepEqual(offenders, []);
});
