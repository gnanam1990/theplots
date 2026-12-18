// @ts-check
/*
 * Presentation helpers for the Ask answer: where each block sits on the grid, and what the
 * epitaph plate (the answer's hero) and the stat plaques say. Everything here is read from
 * the host's facts (the curated stones) and the server's plan, never from model text, and
 * nothing here changes what a question may show.
 */

/** @typedef {"negative" | "unknown" | "neutral"} Tone */
/** @typedef {{ tone: Tone, word: string, icon: "refused" | "missing" | "guide" | "buried" | "open" | "stones" }} Status */
/** @typedef {{ value: string, unit: string, label: string }} Figure */
/** @typedef {{ label: string, value: string, unit: string }} Stat */
/**
 * @typedef {{ id: string, ticker: string, dates: string, born: number, died: number | null, lifespan: number | null, plot: number }} ViewGrave
 */

/** Blocks that pair as "picture beside its words" on wide screens. */
const PAIRS = /** @type {const} */ ([
  ["Tombstone", "Obituary", 4],
  ["Tombstone", "LastPost", 4],
  ["PlotsIndex", "CollapseChart", 5],
]);
const COLUMNS = 12;
const MAX_SIDE_BY_SIDE = 3;

/**
 * Column spans on the 12-column desktop grid, one per block, in reading order. A stone sits
 * beside its obituary or last words (4 + 8), an index beside its chart (5 + 7), a run of the
 * same block shares a row (up to three across), and anything else takes the full row.
 * Phones stack every block whatever the span.
 * @param {readonly string[]} types the component name of each block, in order
 * @returns {number[]}
 */
export function blockSpans(types) {
  const spans = types.map(() => COLUMNS);
  let i = 0;
  while (i < types.length) {
    const here = types[i];
    const next = types[i + 1];
    const pair = PAIRS.find(([a, b]) => (here === a && next === b) || (here === b && next === a));
    if (pair && next !== undefined) {
      const narrow = pair[2];
      spans[i] = here === pair[0] ? narrow : COLUMNS - narrow;
      spans[i + 1] = COLUMNS - spans[i];
      i += 2;
      continue;
    }
    let run = 1;
    while (types[i + run] === here && here !== "Notice") run += 1;
    const across = Math.min(run, MAX_SIDE_BY_SIDE);
    for (let k = 0; k < run; k += 1) spans[i + k] = COLUMNS / across;
    i += run;
  }
  return spans;
}

/** How each fixed notice reads as a status: a tone, an icon and a word. */
const NOTICE_STATUS = /** @type {const} */ ({
  not_buried: { tone: "unknown", word: "Not buried", icon: "missing" },
  living: { tone: "negative", word: "Refused", icon: "refused" },
  no_advice: { tone: "negative", word: "Refused", icon: "refused" },
  no_people: { tone: "negative", word: "Refused", icon: "refused" },
  no_record: { tone: "unknown", word: "No record", icon: "missing" },
  no_year: { tone: "unknown", word: "No stone", icon: "missing" },
  help: { tone: "neutral", word: "Guide", icon: "guide" },
});

/**
 * The status a notice kind carries.
 * @param {string} kind
 * @returns {Status}
 */
export function noticeStatus(kind) {
  return /** @type {Record<string, Status>} */ (NOTICE_STATUS)[kind] ?? { tone: "unknown", word: "Notice", icon: "missing" };
}

/** @param {number[]} values */
function range(values) {
  const low = Math.min(...values);
  const high = Math.max(...values);
  return low === high ? String(low) : `${low}–${high}`;
}

/** @param {number} n @param {string} one @param {string} many */
const plural = (n, one, many) => (n === 1 ? one : many);

/** @param {unknown} value @returns {value is { type: "element", typeName: string }} */
export function isElement(value) {
  return typeof value === "object" && value !== null && /** @type {{ type?: unknown }} */ (value).type === "element";
}

/**
 * What the epitaph plate says beside the heading: a status with an icon and a word, the
 * subject line, and at most one key figure.
 * @param {{ intent: string | null, notice: string | null, graves: readonly ViewGrave[], carved: number }} answer
 * @returns {{ status: Status, subject: string | null, figure: Figure | null }}
 */
export function heroFor({ intent, notice, graves, carved }) {
  if (intent === "notice" || notice) return { status: noticeStatus(notice ?? ""), subject: null, figure: null };
  if (graves.length === 0) return { status: { tone: "unknown", word: "No stone", icon: "missing" }, subject: null, figure: null };
  if (graves.length === 1) {
    const [grave] = graves;
    const subject = `${grave.ticker} · ${grave.dates}`;
    if (grave.died === null || grave.lifespan === null) {
      return { status: { tone: "neutral", word: "Stone open", icon: "open" }, subject, figure: { value: String(grave.born), unit: "", label: "first year carved" } };
    }
    if (grave.lifespan === 0) {
      return { status: { tone: "neutral", word: `Buried ${grave.died}`, icon: "buried" }, subject, figure: { value: String(grave.died), unit: "", label: "born and buried" } };
    }
    return {
      status: { tone: "neutral", word: `Buried ${grave.died}`, icon: "buried" },
      subject,
      figure: { value: String(grave.lifespan), unit: plural(grave.lifespan, "year", "years"), label: "lived about" },
    };
  }
  const deaths = graves.flatMap((grave) => (grave.died === null ? [] : [grave.died]));
  const sameYear = deaths.length === graves.length && new Set(deaths).size === 1;
  return {
    status: sameYear ? { tone: "neutral", word: `Buried ${deaths[0]}`, icon: "buried" } : { tone: "neutral", word: `${graves.length} stones`, icon: "stones" },
    subject: graves.map((grave) => grave.ticker).join(" · "),
    figure: { value: String(graves.length), unit: "", label: `${plural(graves.length, "stone", "stones")} of ${carved} plots` },
  };
}

/**
 * The stat plaques under the plate: three facts read off the carved years. None for a
 * notice, which shows no stone.
 * @param {{ intent: string | null, notice: string | null, graves: readonly ViewGrave[], carved: number }} answer
 * @returns {Stat[]}
 */
export function statsFor({ intent, notice, graves, carved }) {
  if (intent === "notice" || notice || graves.length === 0) return [];
  if (graves.length === 1) {
    const [grave] = graves;
    return [
      { label: "Born", value: String(grave.born), unit: "" },
      { label: "Buried", value: grave.died === null ? "Open" : String(grave.died), unit: "" },
      { label: "Plot", value: String(grave.plot), unit: `of ${carved}` },
    ];
  }
  const deaths = graves.flatMap((grave) => (grave.died === null ? [] : [grave.died]));
  const spans = graves.flatMap((grave) => (grave.lifespan === null ? [] : [grave.lifespan]));
  const open = graves.length - deaths.length;
  return [
    { label: "Born", value: range(graves.map((grave) => grave.born)), unit: "" },
    { label: "Buried", value: deaths.length > 0 ? range(deaths) : "Open", unit: open > 0 && deaths.length > 0 ? `+${open} open` : "" },
    { label: "Stood", value: spans.length > 0 ? range(spans) : "Open", unit: spans.length > 0 ? "years" : "" },
  ];
}

/**
 * @typedef {{ id: string, ticker: string, born: number, end: number, open: boolean, lifespan: number | null }} ChartRowIn
 * @typedef {ChartRowIn & { left: number, width: number }} ChartBar
 */

/** The shortest bar drawn, in percent of the track, so a one-year stone still shows. */
const MIN_BAR_PCT = 2;
const MAX_TICKS = 6;

/**
 * Where the lifespan chart puts each bar and year mark, in percent of the track. An open
 * stone (no death year carved) runs to the right edge, so a chart of one open stone shows
 * a full open bar rather than a stub.
 * @param {{ from: number, to: number, rows: readonly ChartRowIn[] }} chart
 * @returns {{ ticks: { year: number, at: number }[], bars: ChartBar[] }}
 */
export function chartLayout(chart) {
  const span = chart.to - chart.from;
  const at = (/** @type {number} */ year) => (span === 0 ? 0 : ((year - chart.from) / span) * 100);
  const step = Math.max(1, Math.ceil(span / MAX_TICKS));
  /** @type {number[]} */
  const years = [];
  for (let year = chart.from; year <= chart.to; year += step) years.push(year);
  if (years[years.length - 1] !== chart.to) years[years.length > 1 ? years.length - 1 : 1] = chart.to;
  const bars = chart.rows.map((row) => {
    const left = at(row.born);
    const right = row.open ? 100 : at(row.end);
    return { ...row, left, width: Math.min(100 - left, Math.max(MIN_BAR_PCT, right - left)) };
  });
  return { ticks: years.map((year) => ({ year, at: at(year) })), bars };
}
