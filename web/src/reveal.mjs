// @ts-check

/**
 * How the browser plays a finished program in, one statement at a time. Blank lines are
 * dropped so they cost no time, and the step shrinks so the whole reveal stays under maxMs
 * however the program is formatted.
 * @param {string} program
 * @param {{ stepMs: number, maxMs: number }} pace
 * @returns {{ lines: string[], stepMs: number }}
 */
export function revealPlan(program, { stepMs, maxMs }) {
  const lines = program.split("\n").filter((line) => line.trim() !== "");
  const steps = Math.max(1, lines.length - 1);
  return { lines, stepMs: Math.min(stepMs, Math.floor(maxMs / steps)) };
}
