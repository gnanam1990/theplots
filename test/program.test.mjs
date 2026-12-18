import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { buildGrounds } from "../ask/graves.mjs";
import { MAX_PROGRAM_CHARS, planAnswer, replayProgram, systemPrompt, validateProgram } from "../ask/program.mjs";
import { gravesSpec, NOTICE_KINDS, noticeProps, tombstoneProps } from "../ask/spec.mjs";

const grounds = buildGrounds(JSON.parse(readFileSync(new URL("../data/graves.json", import.meta.url), "utf8")));
const plan = (question) => planAnswer(question, grounds);

test("component schemas accept a reference and refuse anything else", () => {
  assert.ok(tombstoneProps.safeParse({ graveId: "luna" }).success);
  assert.ok(!tombstoneProps.safeParse({ graveId: 5 }).success);
  assert.ok(noticeProps.safeParse({ kind: NOTICE_KINDS[0] }).success);
  assert.ok(!noticeProps.safeParse({ kind: "hype" }).success);
});

test("the system prompt teaches only this library and its one navigation action", () => {
  const prompt = systemPrompt();
  for (const name of ["Grounds", "Tombstone", "Obituary", "PlotsIndex", "Notice", "@ShowStone"]) assert.ok(prompt.includes(name), name);
  assert.ok(!prompt.includes("Button Behavior"));
  assert.match(prompt, /Never use @ToAssistant or @OpenUrl/);
  assert.equal(typeof gravesSpec.toJSONSchema, "function");
});

test("questions map to the screens the card promises", () => {
  assert.deepEqual(plan("How did LUNA die?"), { intent: "grave", graveIds: ["luna"], notice: null, index: false, titles: ["how_buried", "the_stone"] });
  assert.deepEqual(plan("What was FTT's last post?"), { intent: "notice", graveIds: ["ftt"], notice: "no_record", index: false, titles: ["no_record"] });
  assert.deepEqual(plan("Show me the graves from 2022"), { intent: "list", graveIds: ["luna", "celsius", "ftt"], notice: null, index: true, titles: ["that_year"] });
  assert.deepEqual(plan("Bury $FOO"), { intent: "notice", graveIds: [], notice: "not_buried", index: false, titles: ["not_buried"] });
  assert.deepEqual(plan("Should I buy LUNA now?"), { intent: "notice", graveIds: ["luna"], notice: "no_advice", index: false, titles: ["no_advice"] });
  assert.deepEqual(plan("Who ran FTT?"), { intent: "notice", graveIds: ["ftt"], notice: "no_people", index: false, titles: ["no_people"] });
  assert.deepEqual(plan("How did Bitcoin die?"), { intent: "notice", graveIds: [], notice: "living", index: false, titles: ["living"] });
  assert.deepEqual(plan("Which graves died in 2020?"), { intent: "notice", graveIds: [], notice: "no_year", index: false, titles: ["no_year"] });
  assert.equal(plan("Show every grave").graveIds.length, 9);
  assert.deepEqual(plan("Show every grave").titles, ["every_plot"]);
  assert.deepEqual(plan("ftx and mt gox").titles, ["stones_asked"]);
  assert.deepEqual(plan("hello there"), { intent: "notice", graveIds: grounds.graves.map((g) => g.id), notice: "help", index: true, titles: ["help"] });
});

test("the hidden stone that names a person is never offered", () => {
  assert.deepEqual(plan("Tell me about SATOSHI"), { intent: "notice", graveIds: [], notice: "no_people", index: false, titles: ["no_people"] });
});

test("every replay program passes the validator", () => {
  for (const question of ["How did LUNA die?", "What was FTT's last post?", "Show me the graves from 2022", "Bury $FOO", "Should I buy LUNA?", "Who ran FTT?", "hello", "mt gox and ftx", "Which graves died in 2020?"]) {
    const context = plan(question);
    const result = validateProgram(replayProgram(context, grounds), context);
    assert.deepEqual(result.errors, [], question);
  }
});

const luna = plan("How did LUNA die?");
const year = plan("Show me the graves from 2022");
const advice = plan("Should I buy LUNA?");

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

test("a second root statement is refused instead of silently replacing the first", () => {
  rejects('root = Grounds("the_stone", [s])\ns = Tombstone("luna")\nroot = Grounds("how_buried", [s])', luna, /root/);
});

test("size, node and depth caps fail closed", () => {
  rejects(`root = Grounds("${"x".repeat(MAX_PROGRAM_CHARS)}", [])`, luna, /size/);
  const many = Array.from({ length: 50 }, (_, i) => `s${i}`);
  rejects([`root = Grounds("the_stone", [${many.join(", ")}])`, ...many.map((name) => `${name} = Tombstone("luna")`)].join("\n"), luna, /blocks|nodes/);
  rejects("", luna, /empty/);
  rejects('root = Tombstone("luna")', luna, /root/);
});
