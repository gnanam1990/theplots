// @ts-check
import { modelInput, planAnswer, replayProgram, systemPrompt, validateProgram } from "./program.mjs";

/**
 * @typedef {import("./graves.mjs").Grounds} Grounds
 * @typedef {import("./graves.mjs").Grave} Grave
 * @typedef {import("./live.mjs").LiveModel} LiveModel
 * @typedef {"replay_default" | "provider_unavailable" | "invalid_output"} ReplayReason
 * @typedef {{ graves: Record<string, Grave>, carved: number, shown: number }} AnswerFacts
 * @typedef {{ mode: "live" | "replay", reason: ReplayReason | null, program: string, facts: AnswerFacts, intent: string, notice: string | null }} Answer
 */

/**
 * Answers one question. At most one model call; anything the validator refuses, or any
 * provider failure, falls back to the code-built screen, labelled as replay with its reason.
 * @param {string} question
 * @param {{ grounds: Grounds, live?: LiveModel }} deps
 * @returns {Promise<Answer>}
 */
export async function answerQuestion(question, { grounds, live }) {
  const context = planAnswer(question, grounds);
  const facts = {
    graves: Object.fromEntries(context.graveIds.map((id) => [id, grounds.byId[id]])),
    carved: grounds.carved,
    shown: grounds.graves.length,
  };
  /** @param {ReplayReason} reason @returns {Answer} */
  const replay = (reason) => ({ mode: "replay", reason, program: replayProgram(context, grounds), facts, intent: context.intent, notice: context.notice });
  if (!live) return replay("replay_default");
  let program;
  try {
    program = await live(systemPrompt(), JSON.stringify(modelInput(question, context, grounds)));
  } catch {
    return replay("provider_unavailable");
  }
  if (!validateProgram(program, context).ok) return replay("invalid_output");
  return { mode: "live", reason: null, program, facts, intent: context.intent, notice: context.notice };
}
