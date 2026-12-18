import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { buildGrounds, findGraves, gravesDiedIn, parseDates, slug } from "../ask/graves.mjs";

const rows = JSON.parse(readFileSync(new URL("../data/graves.json", import.meta.url), "utf8"));
const page = readFileSync(new URL("../public/index.html", import.meta.url), "utf8");

/** The GRAVES rows exactly as the existing page carves them. */
function pageGraves() {
  const block = /const GRAVES = \[([\s\S]*?)\];/.exec(page)?.[1] ?? "";
  return [...block.matchAll(/\["([^"]*)",\s*"([^"]*)",\s*"([^"]*)"\]/g)].map((m) => ({ ticker: m[1], dates: m[2], epitaph: m[3] }));
}

test("the curated data is word for word what the page carves", () => {
  const carved = pageGraves();
  assert.equal(carved.length, 10);
  assert.deepEqual(rows.map(({ ticker, dates, epitaph }) => ({ ticker, dates, epitaph })), carved);
});

test("every id is the slug of its ticker, the same anchor the page gives each plot", () => {
  for (const row of rows) assert.equal(row.id, slug(row.ticker));
  assert.match(page, /el\.id = "plot-" \+ slug\(t\)/);
});

test("dates parse into years, with an open stone kept open", () => {
  assert.deepEqual(parseDates("2019 — 2022"), { born: 2019, died: 2022 });
  assert.deepEqual(parseDates("2013 —"), { born: 2013, died: null });
  assert.throws(() => parseDates("soon"));
});

test("the grounds leave out a stone that names a person and number plots as the page does", () => {
  const grounds = buildGrounds(rows);
  assert.equal(grounds.carved, 10);
  assert.equal(grounds.graves.length, 9);
  assert.ok(!grounds.graves.some((grave) => grave.id === "satoshi"));
  const luna = grounds.byId.luna;
  assert.deepEqual(
    { born: luna.born, died: luna.died, lifespan: luna.lifespan, plot: luna.plot },
    { born: 2019, died: 2022, lifespan: 3, plot: 5 },
  );
  assert.equal(grounds.byId["the-drive"].lifespan, null);
  assert.equal(grounds.byId.squid.lifespan, 0);
});

test("a question finds graves by ticker or a plain alias, in page order", () => {
  const { graves } = buildGrounds(rows);
  assert.deepEqual(findGraves("How did LUNA die?", graves).map((g) => g.id), ["luna"]);
  assert.deepEqual(findGraves("what happened to ftx and mt gox", graves).map((g) => g.id), ["mt-gox", "ftt"]);
  assert.deepEqual(findGraves("the lunar eclipse", graves), []);
});

test("graves are found by the year carved as their death", () => {
  const { graves } = buildGrounds(rows);
  assert.deepEqual(gravesDiedIn(graves, 2022).map((g) => g.id), ["luna", "celsius", "ftt"]);
  assert.deepEqual(gravesDiedIn(graves, 2020), []);
});
