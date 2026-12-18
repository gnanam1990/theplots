// @ts-check
import { action, createLibrary, defineAction, defineComponent } from "@openuidev/lang-core";
import { z } from "zod/v4";

/*
 * The Ask vocabulary without renderers. The server (prompt, parser, validator) and the
 * browser (web/src/library.tsx) share these schemas, so the model, the validator and the
 * page agree on one set of components. Components carry grave references only: the host
 * looks up every name, date, epitaph and number.
 */

/** The one action. It only scrolls the page to a stone that is already carved there. */
export const showStoneAction = defineAction({
  name: "ShowStone",
  description: "Scroll the page to this stone in the grounds. Navigation only; it changes nothing.",
  params: z.object({ graveId: z.string().describe("A grave reference from the request") }),
});

/** Fixed sentences the host writes. The model picks one kind; it never writes the text. */
export const NOTICE_KINDS = /** @type {const} */ (["not_buried", "living", "no_advice", "no_people", "no_record", "no_year", "help"]);

export const tombstoneProps = z.object({
  graveId: z.string().describe("A grave reference from the request"),
  onShow: action().optional().describe("@ShowStone with the same grave reference"),
});

export const obituaryProps = z.object({
  graveId: z.string().describe("A grave reference from the request"),
});

export const plotsIndexProps = z.object({
  graveIds: z.array(z.string()).describe("Every grave reference from the request, in request order"),
});

export const noticeProps = z.object({
  kind: z.enum(NOTICE_KINDS).describe("The notice kind the request names"),
});

export const DESCRIPTIONS = /** @type {const} */ ({
  Grounds: "The single root. A short title and one to four blocks in reading order.",
  Tombstone: "The carved headstone for one grave: its name and dates, drawn by the host.",
  Obituary: "The host's account of one grave: dates, the time it lived, and its epitaph word for word.",
  PlotsIndex: "A row of stones with their dates and epitaphs, for a list of graves.",
  Notice: "A fixed host sentence: not buried, never a living project, never advice, never a person, no record, no grave that year, or help.",
});

const TombstoneSpec = defineComponent({ name: "Tombstone", description: DESCRIPTIONS.Tombstone, props: tombstoneProps, component: null });
const ObituarySpec = defineComponent({ name: "Obituary", description: DESCRIPTIONS.Obituary, props: obituaryProps, component: null });
const PlotsIndexSpec = defineComponent({ name: "PlotsIndex", description: DESCRIPTIONS.PlotsIndex, props: plotsIndexProps, component: null });
const NoticeSpec = defineComponent({ name: "Notice", description: DESCRIPTIONS.Notice, props: noticeProps, component: null });

export const groundsProps = z.object({
  title: z.string().describe("A short heading, at most sixty characters: no digits, no people, no projects outside the request, no prices or advice"),
  blocks: z.array(z.union([TombstoneSpec.ref, ObituarySpec.ref, PlotsIndexSpec.ref, NoticeSpec.ref])).describe("One to four blocks in reading order"),
});

const GroundsSpec = defineComponent({ name: "Grounds", description: DESCRIPTIONS.Grounds, props: groundsProps, component: null });

export const COMPONENT_NAMES = /** @type {const} */ (["Grounds", "Tombstone", "Obituary", "PlotsIndex", "Notice"]);
export const ACTIONS = [showStoneAction];

/** Renderer-free library: the prompt and the JSON schema for the parser. */
export const gravesSpec = createLibrary({
  root: "Grounds",
  components: [GroundsSpec, TombstoneSpec, ObituarySpec, PlotsIndexSpec, NoticeSpec],
  actions: ACTIONS,
});
