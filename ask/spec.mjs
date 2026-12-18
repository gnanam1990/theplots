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

/**
 * Headings the host writes. The model picks one of the keys the request offers, so it never
 * writes free text: no name, figure or forecast can reach the page through the title.
 * "{ticker}" is filled in by the host from the one grave on screen.
 */
export const TITLES = /** @type {const} */ ({
  how_buried: "How {ticker} was buried",
  the_stone: "What the stone says",
  stones_asked: "The stones you asked about",
  that_year: "The graves of that year",
  every_plot: "Every plot in the grounds",
  not_buried: "Not buried yet",
  living: "The grounds keep only the dead",
  no_advice: "No forecasts in the grounds",
  no_people: "Only the coin gets a stone",
  no_record: "Only the stone survives",
  no_year: "No stone carries that year",
  help: "Walk the grounds",
});

/** @typedef {keyof typeof TITLES} TitleKey */
export const TITLE_KEYS = /** @type {[TitleKey, ...TitleKey[]]} */ (Object.keys(TITLES));

/**
 * The heading text for a key. A "{ticker}" title needs exactly one grave.
 * @param {TitleKey} key
 * @param {readonly { ticker: string }[]} graves
 */
export function titleText(key, graves) {
  const text = TITLES[key];
  if (!text.includes("{ticker}")) return text;
  return graves.length === 1 ? text.replace("{ticker}", graves[0].ticker) : TITLES.stones_asked;
}

export const groundsProps = z.object({
  title: z.enum(TITLE_KEYS).describe("One heading key that the request offers in titles"),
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
