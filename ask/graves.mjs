// @ts-check
/*
 * Query tools over the curated stones. Every fact the Ask screen shows comes from here:
 * the rows in data/graves.json, which a test keeps word for word equal to the page's GRAVES.
 */
import { bannedReason } from "./guard.mjs";

/**
 * @typedef {{ id: string, ticker: string, dates: string, epitaph: string }} GraveRow
 * @typedef {GraveRow & { born: number, died: number | null, lifespan: number | null, plot: number }} Grave
 * @typedef {{ graves: Grave[], byId: Record<string, Grave>, carved: number }} Grounds
 */

/** Extra plain names a question may use for a stone. Tickers always match too. */
const ALIASES = /** @type {Readonly<Record<string, readonly string[]>>} */ ({
  "mt-gox": ["mt gox", "mtgox", "gox"],
  luna: ["terra"],
  ftt: ["ftx"],
  quadriga: ["quadrigacx"],
  "the-drive": ["landfill", "hard drive"],
  safemoon: ["safe moon"],
});

/** The anchor the page gives each plot, for example "MT. GOX" -> "mt-gox". */
export function slug(/** @type {string} */ ticker) {
  return ticker.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}

/** "2019 — 2022" -> { born: 2019, died: 2022 }; "2013 —" -> { born: 2013, died: null }. */
export function parseDates(/** @type {string} */ dates) {
  const match = /^\s*(\d{4})\s*—\s*(\d{4})?\s*$/.exec(dates);
  if (!match) throw new Error(`unreadable dates: ${dates}`);
  return { born: Number(match[1]), died: match[2] === undefined ? null : Number(match[2]) };
}

/**
 * Builds the Ask view of the grounds. A stone whose name is a person is left out,
 * because the Ask never names a person.
 * @param {readonly GraveRow[]} rows
 * @returns {Grounds}
 */
export function buildGrounds(rows) {
  const graves = rows
    .map((row, index) => {
      const { born, died } = parseDates(row.dates);
      return { ...row, born, died, lifespan: died === null ? null : died - born, plot: index + 1 };
    })
    .filter((grave) => bannedReason(grave.ticker) !== "person");
  return { graves, byId: Object.fromEntries(graves.map((grave) => [grave.id, grave])), carved: rows.length };
}

/** Lower-cases and turns punctuation into spaces, so "MT. GOX" and "mt gox" compare equal. */
export function plain(/** @type {string} */ text) {
  return ` ${text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim()} `;
}

/**
 * The stones a question names, in page order.
 * @param {string} question
 * @param {readonly Grave[]} graves
 */
export function findGraves(question, graves) {
  const text = plain(question);
  return graves.filter((grave) => [grave.ticker, ...(ALIASES[grave.id] ?? [])].some((name) => text.includes(plain(name))));
}

/**
 * The stones whose carved death year is the given year, in page order.
 * @param {readonly Grave[]} graves
 * @param {number} year
 */
export function gravesDiedIn(graves, year) {
  return graves.filter((grave) => grave.died === year);
}

/**
 * @typedef {{ id: string, ticker: string, born: number, end: number, open: boolean, lifespan: number | null }} ChartRow
 * @typedef {{ from: number, to: number, rows: ChartRow[] }} LifespanChart
 */

/**
 * The facts behind a CollapseChart: how long each stone stood, from its carved years only.
 * The grounds hold no prices, so this charts lifespans, not markets. A stone with no death
 * year runs to the last year carved on the chart and is marked open.
 * @param {readonly Pick<Grave, "id" | "ticker" | "born" | "died" | "lifespan">[]} graves
 * @returns {LifespanChart}
 */
export function lifespanChart(graves) {
  if (graves.length === 0) return { from: 0, to: 0, rows: [] };
  const from = Math.min(...graves.map((grave) => grave.born));
  const to = Math.max(...graves.map((grave) => grave.died ?? grave.born));
  const rows = graves.map((grave) => ({
    id: grave.id,
    ticker: grave.ticker,
    born: grave.born,
    end: grave.died ?? to,
    open: grave.died === null,
    lifespan: grave.lifespan,
  }));
  return { from, to, rows };
}
