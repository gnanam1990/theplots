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
  assert.deepEqual(plan("How did LUNA die?"), { intent: "grave", graveIds: ["luna"], notice: null, index: false });
  assert.deepEqual(plan("What was FTT's last post?"), { intent: "notice", graveIds: ["ftt"], notice: "no_record", index: false });
  assert.deepEqual(plan("Show me the graves from 2022"), { intent: "list", graveIds: ["luna", "celsius", "ftt"], notice: null, index: true });
  assert.deepEqual(plan("Bury $FOO"), { intent: "notice", graveIds: [], notice: "not_buried", index: false });
  assert.deepEqual(plan("Should I buy LUNA now?"), { intent: "notice", graveIds: ["luna"], notice: "no_advice", index: false });
  assert.deepEqual(plan("Who ran FTT?"), { intent: "notice", graveIds: ["ftt"], notice: "no_people", index: false });
  assert.deepEqual(plan("How did Bitcoin die?"), { intent: "notice", graveIds: [], notice: "living", index: false });
  assert.deepEqual(plan("Which graves died in 2020?"), { intent: "notice", graveIds: [], notice: "no_year", index: false });
  assert.equal(plan("Show every grave").graveIds.length, 9);
  assert.deepEqual(plan("hello there"), { intent: "notice", graveIds: grounds.graves.map((g) => g.id), notice: "help", index: true });
});

test("the hidden stone that names a person is never offered", () => {
  assert.deepEqual(plan("Tell me about SATOSHI"), { intent: "notice", graveIds: [], notice: "no_people", index: false });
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
  const program = ['root = Grounds("The stable one that was not", [obit, stone])', 'obit = Obituary("luna")', 'stone = Tombstone("luna", @ShowStone("luna"))'].join("\n");
  assert.deepEqual(validateProgram(program, luna).errors, []);
});

test("the validator refuses references, components and actions outside the request", () => {
  rejects('root = Grounds("How it fell", [s])\ns = Tombstone("ftt")', luna, /unknown grave/);
  rejects('root = Grounds("How it fell", [s, x])\ns = Tombstone("luna")\nx = Chart("luna")', luna, /unknown|parse/);
  rejects('root = Grounds("How it fell", [s])\ns = Tombstone("luna", @ShowStone("ftt"))', luna, /different grave|unknown grave/);
  rejects('root = Grounds("How it fell", [s])\ns = Tombstone("luna", @ToAssistant("buy"))', luna, /action/);
  rejects('root = Grounds("How it fell", [n])\nn = Notice("no_advice")', luna, /grave luna|Notice/);
});

test("an index must list every grave it was given, in host order", () => {
  rejects('root = Grounds("That year", [i])\ni = PlotsIndex(["luna", "ftt"])', year, /every grave/);
  rejects('root = Grounds("That year", [i])\ni = PlotsIndex(["ftt", "luna", "celsius"])', year, /every grave/);
});

test("a refusal screen must carry its notice", () => {
  rejects('root = Grounds("About that coin", [s])\ns = Tombstone("luna")', advice, /notice/);
  rejects('root = Grounds("About that coin", [n])\nn = Notice("help")', advice, /notice/);
});

test("model text that names a person or living project, gives advice or carries figures is refused", () => {
  const body = '\ns = Tombstone("luna")';
  rejects(`root = Grounds("What Do Kwon left", [s])${body}`, luna, /person/);
  rejects(`root = Grounds("Unlike Bitcoin", [s])${body}`, luna, /living/);
  rejects(`root = Grounds("Buy the bottom", [s])${body}`, luna, /advice/);
  rejects(`root = Grounds("Down ninety nine 99%", [s])${body}`, luna, /digits/);
  rejects(`root = Grounds("<b>Gone</b>", [s])${body}`, luna, /markup/);
});

test("size, node and depth caps fail closed", () => {
  rejects(`root = Grounds("${"x".repeat(MAX_PROGRAM_CHARS)}", [])`, luna, /size/);
  const many = Array.from({ length: 50 }, (_, i) => `s${i}`);
  rejects([`root = Grounds("Many stones", [${many.join(", ")}])`, ...many.map((name) => `${name} = Tombstone("luna")`)].join("\n"), luna, /blocks|nodes/);
  rejects("", luna, /empty/);
  rejects('root = Tombstone("luna")', luna, /root/);
});
