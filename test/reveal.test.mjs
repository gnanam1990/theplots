import { test } from "node:test";
import assert from "node:assert/strict";
import { revealPlan } from "../web/src/reveal.mjs";

test("the program plays in one statement at a time at the normal pace", () => {
  const plan = revealPlan('root = Grounds("the_stone", [s])\ns = Tombstone("luna")', { stepMs: 110, maxMs: 1500 });
  assert.deepEqual(plan, { lines: ['root = Grounds("the_stone", [s])', 's = Tombstone("luna")'], stepMs: 110 });
});

test("blank lines cost nothing and the whole reveal is capped", () => {
  const program = ['root = Grounds("the_stone", [s])', ...Array(1000).fill("   "), 's = Tombstone("luna")'].join("\n");
  assert.equal(revealPlan(program, { stepMs: 110, maxMs: 1500 }).lines.length, 2);
  const long = Array.from({ length: 200 }, (_, i) => `s${i} = Tombstone("luna")`).join("\n");
  const plan = revealPlan(long, { stepMs: 110, maxMs: 1500 });
  assert.ok(plan.stepMs * (plan.lines.length - 1) <= 1500, `total ${plan.stepMs * (plan.lines.length - 1)} ms`);
});
