import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { buildGrounds } from "../ask/graves.mjs";
import { blockSpans, heroFor, noticeStatus, statsFor } from "../web/src/view.mjs";

const grounds = buildGrounds(JSON.parse(readFileSync(new URL("../data/graves.json", import.meta.url), "utf8")));
const pick = (/** @type {string[]} */ ...ids) => ids.map((id) => grounds.byId[id]);

test("a stone sits beside its obituary or last words, and an index beside its chart", () => {
  assert.deepEqual(blockSpans(["Tombstone", "Obituary"]), [4, 8]);
  assert.deepEqual(blockSpans(["LastPost", "Tombstone"]), [8, 4]);
  assert.deepEqual(blockSpans(["PlotsIndex", "CollapseChart"]), [5, 7]);
  assert.deepEqual(blockSpans(["CollapseChart", "PlotsIndex"]), [7, 5]);
  assert.deepEqual(blockSpans(["Tombstone", "Obituary", "CollapseChart"]), [4, 8, 12]);
});

test("notices take the full row, and a run of the same block shares one, three across at most", () => {
  assert.deepEqual(blockSpans(["Notice", "PlotsIndex"]), [12, 12]);
  assert.deepEqual(blockSpans(["Notice", "Notice"]), [12, 12]);
  assert.deepEqual(blockSpans(["Tombstone", "Tombstone"]), [6, 6]);
  assert.deepEqual(blockSpans(["Tombstone", "Tombstone", "Tombstone"]), [4, 4, 4]);
  assert.deepEqual(blockSpans(["LastPost", "LastPost"]), [6, 6]);
  assert.deepEqual(blockSpans([]), []);
});

test("every row of a laid-out answer adds up to whole rows of twelve", () => {
  const screens = [["Tombstone", "Obituary"], ["Notice", "PlotsIndex"], ["PlotsIndex", "CollapseChart"], ["Tombstone", "Tombstone", "Tombstone", "CollapseChart"], ["LastPost", "Tombstone"]];
  for (const screen of screens) assert.equal(blockSpans(screen).reduce((a, b) => a + b, 0) % 12, 0, screen.join(","));
});

test("the plate for one stone says when it was buried and how long it lived, from the carved years", () => {
  const hero = heroFor({ intent: "grave", notice: null, graves: pick("luna"), carved: grounds.carved });
  assert.deepEqual(hero.status, { tone: "neutral", word: "Buried 2022", icon: "buried" });
  assert.equal(hero.subject, "LUNA · 2019 — 2022");
  assert.deepEqual(hero.figure, { value: "3", unit: "years", label: "lived about" });
  assert.deepEqual(statsFor({ intent: "grave", notice: null, graves: pick("luna"), carved: grounds.carved }), [
    { label: "Born", value: "2019", unit: "" },
    { label: "Buried", value: "2022", unit: "" },
    { label: "Plot", value: "5", unit: "of 10" },
  ]);
});

test("an open stone and a stone born and buried in one year are said plainly", () => {
  const drive = heroFor({ intent: "grave", notice: null, graves: pick("the-drive"), carved: 10 });
  assert.equal(drive.status.word, "Stone open");
  assert.deepEqual(drive.figure, { value: "2013", unit: "", label: "first year carved" });
  assert.equal(statsFor({ intent: "grave", notice: null, graves: pick("the-drive"), carved: 10 })[1].value, "Open");
  const squid = heroFor({ intent: "grave", notice: null, graves: pick("squid"), carved: 10 });
  assert.deepEqual(squid.figure, { value: "2021", unit: "", label: "born and buried" });
});

test("a list of stones is summed up as ranges of the carved years", () => {
  const graves = pick("luna", "celsius", "ftt");
  const hero = heroFor({ intent: "list", notice: null, graves, carved: 10 });
  assert.equal(hero.status.word, "Buried 2022");
  assert.deepEqual(hero.figure, { value: "3", unit: "", label: "stones of 10 plots" });
  assert.deepEqual(statsFor({ intent: "list", notice: null, graves, carved: 10 }), [
    { label: "Born", value: "2017–2019", unit: "" },
    { label: "Buried", value: "2022", unit: "" },
    { label: "Stood", value: "3–5", unit: "years" },
  ]);
  const every = statsFor({ intent: "list", notice: null, graves: grounds.graves, carved: 10 });
  assert.deepEqual(every[1], { label: "Buried", value: "2014–2023", unit: "+1 open" });
  assert.equal(heroFor({ intent: "list", notice: null, graves: grounds.graves, carved: 10 }).status.word, "9 stones");
});

test("a notice shows no stone facts, only its status with a word", () => {
  for (const kind of ["living", "no_advice", "no_people"]) assert.deepEqual(noticeStatus(kind), { tone: "negative", word: "Refused", icon: "refused" });
  assert.equal(noticeStatus("not_buried").word, "Not buried");
  assert.equal(noticeStatus("help").tone, "neutral");
  // "Should I buy LUNA now?" names a stone, but the refusal must not show its facts.
  const refused = { intent: "notice", notice: "no_advice", graves: pick("luna"), carved: 10 };
  assert.deepEqual(heroFor(refused), { status: noticeStatus("no_advice"), subject: null, figure: null });
  assert.deepEqual(statsFor(refused), []);
});

test("the lifespan chart places bars by carved year and runs an open stone to the edge", async () => {
  const { lifespanChart } = await import("../ask/graves.mjs");
  const { chartLayout } = await import("../web/src/view.mjs");
  const year2022 = chartLayout(lifespanChart(pick("luna", "celsius", "ftt")));
  assert.deepEqual(year2022.ticks.map((t) => t.year), [2017, 2018, 2019, 2020, 2021, 2022]);
  assert.deepEqual(year2022.bars.map((b) => [b.id, Math.round(b.left), Math.round(b.width)]), [["luna", 40, 60], ["celsius", 0, 100], ["ftt", 40, 60]]);
  // One open stone alone used to draw a short dashed mark; it now runs the whole track.
  const drive = chartLayout(lifespanChart(pick("the-drive")));
  assert.deepEqual(drive.bars.map((b) => [b.open, b.left, b.width]), [[true, 0, 100]]);
  assert.deepEqual(drive.ticks, [{ year: 2013, at: 0 }]);
  // A stone born and buried in one year still shows a mark.
  assert.ok(chartLayout(lifespanChart(pick("squid"))).bars[0].width > 0);
  const every = chartLayout(lifespanChart(grounds.graves));
  assert.ok(every.ticks.length <= 8);
  assert.equal(every.ticks[0].year, 2010);
  assert.equal(every.ticks.at(-1)?.year, 2023);
  for (const bar of every.bars) assert.ok(bar.left >= 0 && bar.left + bar.width <= 100.0001, bar.id);
});
