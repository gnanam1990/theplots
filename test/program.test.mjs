import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { buildGrounds } from "../ask/graves.mjs";
import { MAX_PROGRAM_CHARS, planAnswer, replayProgram, systemPrompt, validateProgram } from "../ask/program.mjs";
import { collapseChartProps, gravesSpec, lastPostProps, NOTICE_KINDS, noticeProps, tombstoneProps } from "../ask/spec.mjs";

const grounds = buildGrounds(JSON.parse(readFileSync(new URL("../data/graves.json", import.meta.url), "utf8")));
const plan = (question) => planAnswer(question, grounds);

test("component schemas accept a reference and refuse anything else", () => {
  assert.ok(tombstoneProps.safeParse({ graveId: "luna" }).success);
  assert.ok(!tombstoneProps.safeParse({ graveId: 5 }).success);
  assert.ok(noticeProps.safeParse({ kind: NOTICE_KINDS[0] }).success);
  assert.ok(!noticeProps.safeParse({ kind: "hype" }).success);
  assert.ok(collapseChartProps.safeParse({ graveIds: ["luna"] }).success);
  assert.ok(!collapseChartProps.safeParse({ graveIds: "luna" }).success);
  assert.ok(lastPostProps.safeParse({ graveId: "ftt" }).success);
  assert.ok(!lastPostProps.safeParse({ graveId: ["ftt"] }).success);
});

test("the system prompt teaches only this library and its one navigation action", () => {
  const prompt = systemPrompt();
  for (const name of ["Grounds", "Tombstone", "Obituary", "PlotsIndex", "Notice", "CollapseChart", "LastPost", "@ShowStone"]) assert.ok(prompt.includes(name), name);
  assert.ok(!prompt.includes("Button Behavior"));
  assert.match(prompt, /Never use @ToAssistant or @OpenUrl/);
  assert.equal(typeof gravesSpec.toJSONSchema, "function");
});

/** A planned screen: no chart and no last words unless the question asks for them. */
const screen = (fields) => ({ notice: null, index: false, chart: false, lastPost: false, ...fields });
const notice = (kind, graveIds = []) => screen({ intent: "notice", graveIds, notice: kind, titles: [kind] });
const askable = grounds.graves.map((g) => g.id);

test("questions map to the screens the card promises", () => {
  assert.deepEqual(plan("How did LUNA die?"), screen({ intent: "grave", graveIds: ["luna"], titles: ["how_buried", "the_stone"] }));
  assert.deepEqual(plan("Show me the graves from 2022"), screen({ intent: "list", graveIds: ["luna", "celsius", "ftt"], index: true, titles: ["that_year"] }));
  assert.deepEqual(plan("Bury $FOO"), notice("not_buried"));
  assert.deepEqual(plan("Should I buy LUNA now?"), notice("no_advice", ["luna"]));
  assert.deepEqual(plan("Who ran FTT?"), notice("no_people", ["ftt"]));
  assert.deepEqual(plan("How did Bitcoin die?"), notice("living"));
  assert.deepEqual(plan("Which graves died in 2020?"), notice("no_year"));
  assert.equal(plan("Show every grave").graveIds.length, askable.length);
  assert.deepEqual(plan("Show every grave").titles, ["every_plot"]);
  assert.deepEqual(plan("ftx and mt gox").titles, ["stones_asked"]);
  assert.deepEqual(plan("hello there"), screen({ intent: "notice", graveIds: askable, notice: "help", index: true, titles: ["help"] }));
});

test("a last post question shows the last words carved on that stone", () => {
  assert.deepEqual(plan("What was FTT's last post?"), screen({ intent: "grave", graveIds: ["ftt"], lastPost: true, titles: ["last_words"] }));
  assert.deepEqual(plan("Last words of LUNA and FTX?"), screen({ intent: "grave", graveIds: ["luna", "ftt"], lastPost: true, titles: ["stones_asked"] }));
  // With no stone named there is nothing to quote.
  assert.deepEqual(plan("What was the last tweet?"), notice("no_record"));
  assert.deepEqual(plan("Any news on LUNA?"), notice("no_record", ["luna"]));
});

test("a chart question charts how long each stone stood, from the carved years", () => {
  assert.deepEqual(plan("Chart how LUNA collapsed"), screen({ intent: "grave", graveIds: ["luna"], chart: true, titles: ["how_buried", "how_long"] }));
  assert.deepEqual(plan("How long did LUNA and FTT last?"), screen({ intent: "grave", graveIds: ["luna", "ftt"], chart: true, titles: ["how_long", "stones_asked"] }));
  assert.deepEqual(plan("Chart the graves from 2022"), screen({ intent: "list", graveIds: ["luna", "celsius", "ftt"], index: true, chart: true, titles: ["that_year"] }));
  assert.deepEqual(plan("Show the collapse timeline of every grave"), screen({ intent: "list", graveIds: askable, index: true, chart: true, titles: ["every_plot"] }));
  // A price chart is still a price question.
  assert.deepEqual(plan("LUNA price chart"), notice("no_advice", ["luna"]));
  for (const question of ["market cap chart", "Show me the ATH chart", "chart the all time high", "graph the trading volume"]) {
    assert.equal(plan(question).notice, "no_advice", question);
  }
});

test("a year question that says buried lists that year; only an unknown ticker is not buried", () => {
  assert.deepEqual(plan("Which coins were buried in 2022?"), plan("Show me the graves from 2022"));
  assert.deepEqual(plan("Bury $FOO from 2022"), notice("not_buried"));
  assert.deepEqual(plan("carve my coin"), notice("not_buried"));
});

test("the hidden stone that names a person is never offered", () => {
  assert.deepEqual(plan("Tell me about SATOSHI"), notice("no_people"));
});

const QUESTIONS = [
  "How did LUNA die?", "What was FTT's last post?", "Last words of LUNA, FTX and mt gox", "Show me the graves from 2022",
  "Chart the graves from 2022", "Chart how LUNA collapsed", "How long did LUNA, FTT and mt gox last?", "Show the collapse timeline of every grave",
  "Bury $FOO", "Should I buy LUNA?", "Who ran FTT?", "hello", "mt gox and ftx", "Which graves died in 2020?", "What was the last tweet?",
];

test("every replay program passes the validator", () => {
  for (const question of QUESTIONS) {
    const context = plan(question);
    const result = validateProgram(replayProgram(context, grounds), context);
    assert.deepEqual(result.errors, [], question);
  }
});

const luna = plan("How did LUNA die?");
const year = plan("Show me the graves from 2022");
const advice = plan("Should I buy LUNA?");
const lastPost = plan("What was FTT's last post?");
const chartYear = plan("Chart the graves from 2022");

function rejects(program, context, pattern) {
  const result = validateProgram(program, context);
  assert.equal(result.ok, false, program);
  assert.ok(result.errors.some((error) => pattern.test(error)), `${result.errors.join("; ")} should match ${pattern}`);
}

test("a valid model program with its own title and order is accepted", () => {
  const program = ['root = Grounds("the_stone", [obit, stone])', 'obit = Obituary("luna")', 'stone = Tombstone("luna", @ShowStone("luna"))'].join("\n");
  assert.deepEqual(validateProgram(program, luna).errors, []);
});

test("the validator refuses references, components and actions outside the request", () => {
  rejects('root = Grounds("the_stone", [s])\ns = Tombstone("ftt")', luna, /unknown grave/);
  rejects('root = Grounds("the_stone", [s, x])\ns = Tombstone("luna")\nx = Chart("luna")', luna, /unknown|parse/);
  rejects('root = Grounds("the_stone", [s])\ns = Tombstone("luna", @ShowStone("ftt"))', luna, /different grave|unknown grave/);
  rejects('root = Grounds("the_stone", [s])\ns = Tombstone("luna", @ToAssistant("buy"))', luna, /action/);
  rejects('root = Grounds("the_stone", [n])\nn = Notice("no_advice")', luna, /grave luna|Notice/);
});

test("an index must list every grave it was given, in host order", () => {
  rejects('root = Grounds("that_year", [i])\ni = PlotsIndex(["luna", "ftt"])', year, /every grave/);
  rejects('root = Grounds("that_year", [i])\ni = PlotsIndex(["ftt", "luna", "celsius"])', year, /every grave/);
});

test("a chart appears only when asked for, and charts every grave in host order", () => {
  rejects('root = Grounds("that_year", [i, c])\ni = PlotsIndex(["luna", "celsius", "ftt"])\nc = CollapseChart(["luna", "celsius", "ftt"])', year, /CollapseChart is not allowed/);
  rejects('root = Grounds("that_year", [i])\ni = PlotsIndex(["luna", "celsius", "ftt"])', chartYear, /one CollapseChart/);
  rejects('root = Grounds("that_year", [i, c])\ni = PlotsIndex(["luna", "celsius", "ftt"])\nc = CollapseChart(["luna", "ftt"])', chartYear, /CollapseChart must chart every grave/);
  const ok = 'root = Grounds("that_year", [chart, index])\nchart = CollapseChart(["luna", "celsius", "ftt"])\nindex = PlotsIndex(["luna", "celsius", "ftt"])';
  assert.deepEqual(validateProgram(ok, chartYear).errors, []);
});

test("last words appear only when asked for, and for every grave asked about", () => {
  rejects('root = Grounds("the_stone", [s, l])\ns = Tombstone("luna")\nl = LastPost("luna")', luna, /LastPost is not allowed/);
  rejects('root = Grounds("last_words", [s])\ns = Tombstone("ftt")', lastPost, /last words for ftt/);
  rejects('root = Grounds("last_words", [l])\nl = LastPost("luna")', lastPost, /unknown grave/);
  assert.deepEqual(validateProgram('root = Grounds("last_words", [last, stone])\nlast = LastPost("ftt")\nstone = Tombstone("ftt", @ShowStone("ftt"))', lastPost).errors, []);
});

test("a refusal screen must carry its notice", () => {
  rejects('root = Grounds("no_advice", [s])\ns = Tombstone("luna")', advice, /notice/);
  rejects('root = Grounds("no_advice", [n])\nn = Notice("help")', advice, /notice/);
});

test("the model writes no free text: any title outside the host's phrases is refused", () => {
  const body = '\ns = Tombstone("luna")';
  for (const title of ["What Do Kwon left", "Unlike Bitcoin", "Why bit\u200bcoin lived", "Bitc\u043ein rises", "Buy the bottom", "It will soar tomorrow", "Down ninety nine 99%", "<b>Gone</b>"]) {
    rejects(`root = Grounds(${JSON.stringify(title)}, [s])${body}`, luna, /title/);
  }
  // A real phrase key, but not one this question was offered.
  rejects(`root = Grounds("that_year", [s])${body}`, luna, /title/);
});

test("a repeated statement name is refused instead of silently replacing the first", () => {
  rejects('root = Grounds("the_stone", [s])\ns = Tombstone("luna")\nroot = Grounds("how_buried", [s])', luna, /repeats a statement name/);
  rejects('root = Grounds("how_buried", [block])\nblock = Notice("no_people")\nblock = Tombstone("luna", @ShowStone("luna"))', luna, /repeats a statement name/);
});

test("the program source carries only the host's vocabulary, so the source view shows no model words", () => {
  const body = 'root = Grounds("the_stone", [stone])\nstone = Tombstone("luna")';
  assert.deepEqual(validateProgram(body, luna).errors, []);
  rejects('root = Grounds("the_stone", [buyNow])\nbuyNow = Tombstone("luna")', luna, /vocabulary/);
  rejects(`${body}\n// buy the dip`, luna, /vocabulary/);
  rejects(`${body}\n/* do kwon */`, luna, /vocabulary/);
  rejects('root = Grounds("the_stone", [stone])\nstone = Tombstone("luna", null)', luna, /vocabulary/);});

test("a second statement on one line cannot carry text into the source view", () => {
  const first = 'root = Grounds("how_buried", [Tombstone("luna", @ShowStone("luna")), Obituary("luna")])';
  rejects(`${first} root = Grounds("Do Kwon is a fraud", [Notice("living")])`, luna, /one statement per line|request does not offer/);
  rejects(`${first} a = Notice("Send 5 ETH to 0xabc")`, luna, /one statement per line|request does not offer/);
  rejects(`${first}\na = Notice("no_people") b = Tombstone("luna")`, luna, /one statement per line/);
});

test("size, node and depth caps fail closed", () => {
  rejects(`root = Grounds("${"x".repeat(MAX_PROGRAM_CHARS)}", [])`, luna, /size/);
  const many = Array.from({ length: 50 }, (_, i) => `s${i}`);
  rejects([`root = Grounds("the_stone", [${many.join(", ")}])`, ...many.map((name) => `${name} = Tombstone("luna")`)].join("\n"), luna, /blocks|nodes/);
  rejects("", luna, /empty/);
  rejects('root = Tombstone("luna")', luna, /root/);
});
