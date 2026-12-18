import { createLibrary, defineComponent, useTriggerAction } from "@openuidev/react-lang";
import { createContext, Fragment, useContext, type CSSProperties } from "react";
import { lifespanChart, type ChartRow } from "../../ask/graves.mjs";
import { ACTIONS, collapseChartProps, DESCRIPTIONS, groundsProps, lastPostProps, noticeProps, obituaryProps, plotsIndexProps, titleText, tombstoneProps } from "../../ask/spec.mjs";
import { Icon, StatusPill } from "./icons";
import { blockSpans, chartLayout, heroFor, isElement, noticeStatus, statsFor } from "./view.mjs";

/** One curated stone, as the server's facts give it. The generated program only carries its id. */
export interface HostGrave {
  readonly id: string;
  readonly ticker: string;
  readonly dates: string;
  readonly epitaph: string;
  readonly born: number;
  readonly died: number | null;
  readonly lifespan: number | null;
  readonly plot: number;
}

export interface HostData {
  readonly graves: Readonly<Record<string, HostGrave>>;
  readonly carved: number;
  /** The server's plan for the question (grave, list or notice), never the model's. */
  readonly intent: string | null;
  /** The notice kind the server's plan requires, if any. */
  readonly notice: string | null;
}

export const HostDataContext = createContext<HostData>({ graves: {}, carved: 0, intent: null, notice: null });

type NoticeKind = (typeof import("../../ask/spec.mjs").NOTICE_KINDS)[number];

/** The host's own sentences. The model picks a kind and never writes this text. */
export const NOTICE_TEXT: Readonly<Record<NoticeKind, string>> = {
  not_buried: "That coin has no plot here. Nothing is carved until it is buried.",
  living: "The grounds never carve a living project, so there is no stone to show.",
  no_advice: "The grounds keep epitaphs, not forecasts. No prices, predictions or trading advice here.",
  no_people: "The grounds never name a person. Only the coin gets a stone.",
  no_record: "The grounds keep only the stones: their names, dates and epitaphs. No news, prices or posts from the projects are on file.",
  no_year: "No stone in the grounds carries that year of death.",
  help: "Ask how a coin died, or which graves fell in a year. Try “How did LUNA die?”",
};

function Carved({ y, text, size, weight, spacing }: { y: number; text: string; size: number; weight: number; spacing: number }) {
  const depth = Math.max(2, size * 0.035);
  const common = { x: 300, textAnchor: "middle" as const, fontFamily: "'Cinzel',Georgia,serif", fontSize: size, fontWeight: weight, letterSpacing: spacing };
  return (
    <>
      <text {...common} y={y + depth} className="hs-catch">
        {text}
      </text>
      <text {...common} y={y} className="hs-groove">
        {text}
      </text>
    </>
  );
}

/** The same headstone the page draws, as React. Colours come from the hs-* classes (tokens). */
function Headstone({ ticker, dates }: { ticker: string; dates: string }) {
  const cx = 300, base = 472, hw = 190, top = 120, sh = top + hw, ihw = hw - 28, ish = sh + 11;
  // Eight letters at 62 run past the stone's face (SAFEMOON, QUADRIGA), so they carve smaller.
  const size = ticker.length <= 7 ? 62 : 44;
  return (
    <svg viewBox="0 0 600 520" role="img" aria-label={`${ticker}, ${dates}`}>
      <rect x="0" y="470" width="600" height="50" className="hs-ground" />
      <ellipse cx="300" cy="474" rx="200" ry="15" className="hs-mound" />
      <path d={`M${cx - hw} ${base} L${cx - hw} ${sh} A${hw} ${hw} 0 0 1 ${cx + hw} ${sh} L${cx + hw} ${base} Z`} className="hs-face" />
      <path d={`M${cx - hw} ${base} L${cx - hw} ${sh} A${hw} ${hw} 0 0 1 ${cx} ${top} L${cx} ${base} Z`} className="hs-lit" />
      <path d={`M${cx - ihw} ${base} L${cx - ihw} ${ish} A${ihw} ${ihw} 0 0 1 ${cx + ihw} ${ish} L${cx + ihw} ${base}`} className="hs-edge" />
      <Carved y={286} text={ticker} size={size} weight={600} spacing={size * 0.05} />
      <Carved y={352} text={dates} size={26} weight={500} spacing={3} />
    </svg>
  );
}

function useGrave(id: string): HostGrave | undefined {
  return useContext(HostDataContext).graves[id];
}

/** How long the stone stood, worked out by code from the carved years. */
export function lifespanText(grave: HostGrave): string {
  if (grave.died === null || grave.lifespan === null) return "No death date is carved. The stone stays open.";
  if (grave.lifespan === 0) return `Born and buried in ${grave.died}.`;
  return `Lived about ${grave.lifespan} year${grave.lifespan === 1 ? "" : "s"}, ${grave.born} to ${grave.died}.`;
}

/** An epitaph, carved into a small stone plate: the signature detail of every answer. */
function EpitaphPlate({ text }: { text: string }) {
  return (
    <blockquote className="ask-epitaph">
      <p>“{text}”</p>
    </blockquote>
  );
}

const Tombstone = defineComponent({
  name: "Tombstone",
  description: DESCRIPTIONS.Tombstone,
  props: tombstoneProps,
  component: function TombstoneView({ props }) {
    const grave = useGrave(props.graveId);
    const trigger = useTriggerAction();
    if (!grave) return null;
    return (
      <figure className="ask-card ask-stone" data-testid={`tombstone-${grave.id}`}>
        <p className="overline">Plot {String(grave.plot).padStart(2, "0")}</p>
        <Headstone ticker={grave.ticker} dates={grave.dates} />
        <figcaption>{grave.epitaph}</figcaption>
        {props.onShow ? (
          <button type="button" className="btn ask-action" onClick={() => trigger("Show", undefined, props.onShow)}>
            <Icon name="find" />
            Find it in the grounds
          </button>
        ) : null}
      </figure>
    );
  },
});

const Obituary = defineComponent({
  name: "Obituary",
  description: DESCRIPTIONS.Obituary,
  props: obituaryProps,
  component: function ObituaryView({ props }) {
    const grave = useGrave(props.graveId);
    const { carved } = useContext(HostDataContext);
    if (!grave) return null;
    return (
      <article className="ask-card ask-obit" data-testid={`obituary-${grave.id}`}>
        <header className="ask-card-head">
          <p className="overline">Obituary</p>
          <h4>{grave.ticker}</h4>
          <p className="ask-dates">Carved {grave.dates}</p>
        </header>
        <p className="ask-lifespan">{lifespanText(grave)}</p>
        <EpitaphPlate text={grave.epitaph} />
        <ol className="ask-timeline" aria-label={`${grave.ticker}, from the carved years`}>
          <li>
            <span className="ask-tl-dot">
              <Icon name="born" />
            </span>
            <div>
              <p className="ask-tl-title">Born {grave.born}</p>
              <p className="ask-tl-meta">The first year carved on the stone</p>
            </div>
          </li>
          <li className={grave.died === null ? "is-open" : undefined}>
            <span className="ask-tl-dot">
              <Icon name={grave.died === null ? "open" : "buried"} />
            </span>
            <div>
              <p className="ask-tl-title">{grave.died === null ? "No death year carved" : `Buried ${grave.died}`}</p>
              <p className="ask-tl-meta">{grave.died === null ? "The stone stays open" : "The last year carved on the stone"}</p>
            </div>
          </li>
          <li>
            <span className="ask-tl-dot">
              <Icon name="plot" />
            </span>
            <div>
              <p className="ask-tl-title">
                Plot {grave.plot} of {carved}
              </p>
              <p className="ask-tl-meta">The curated stone, word for word</p>
            </div>
          </li>
        </ol>
      </article>
    );
  },
});

const PlotsIndex = defineComponent({
  name: "PlotsIndex",
  description: DESCRIPTIONS.PlotsIndex,
  props: plotsIndexProps,
  component: function PlotsIndexView({ props }) {
    const { graves } = useContext(HostDataContext);
    const rows = props.graveIds.map((id) => graves[id]).filter((grave): grave is HostGrave => grave !== undefined);
    return (
      <div className="ask-card ask-index" data-testid="plots-index">
        <table>
          <caption>
            <span className="overline">Index of the plots</span>
            <span className="ask-count">
              {rows.length} stone{rows.length === 1 ? "" : "s"}
            </span>
          </caption>
          <thead>
            <tr>
              <th scope="col">Plot</th>
              <th scope="col">Stone</th>
              <th scope="col">Carved</th>
              <th scope="col">Epitaph</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((grave) => (
              <tr key={grave.id}>
                <td className="ask-plotno">{String(grave.plot).padStart(2, "0")}</td>
                <th scope="row">
                  <a href={`#plot-${grave.id}`}>{grave.ticker}</a>
                </th>
                <td className="ask-dates">{grave.dates}</td>
                <td className="ask-epitaph-cell">{grave.epitaph}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  },
});

/** One chart row in words, for the list under the chart and for screen readers. */
function chartRowText(row: ChartRow): string {
  if (row.open) return `${row.ticker}: from ${row.born}, no death year carved`;
  if (row.lifespan === 0) return `${row.ticker}: born and buried in ${row.end}`;
  return `${row.ticker}: about ${row.lifespan} year${row.lifespan === 1 ? "" : "s"}, ${row.born} to ${row.end}`;
}

const pct = (value: number) => `${value.toFixed(3)}%`;

const CollapseChart = defineComponent({
  name: "CollapseChart",
  description: DESCRIPTIONS.CollapseChart,
  props: collapseChartProps,
  component: function CollapseChartView({ props }) {
    const { graves } = useContext(HostDataContext);
    const chart = lifespanChart(props.graveIds.map((id) => graves[id]).filter((grave): grave is HostGrave => grave !== undefined));
    if (chart.rows.length === 0) return null;
    const { ticks, bars } = chartLayout(chart);
    const label = chart.rows.map((row) => `${row.ticker} ${row.born} to ${row.open ? "no death year carved" : row.end}`).join(", ");
    const plotStyle = { "--chart-rows": bars.length } as CSSProperties;
    return (
      <figure className="ask-card ask-chart" data-testid="collapse-chart">
        <header className="ask-card-head">
          <p className="overline">Lifespans · in years</p>
          <h4>Years each stone stood</h4>
        </header>
        <div className="ask-chart-plot" role="img" aria-label={`How long each stone stood: ${label}`} style={plotStyle}>
          <div className="ask-chart-lines" aria-hidden="true">
            {ticks.map((tick) => (
              <span key={tick.year} style={{ left: pct(tick.at) }} />
            ))}
          </div>
          {bars.map((bar, i) => (
            <Fragment key={bar.id}>
              <span className="ask-chart-name" style={{ gridRow: i + 1 }}>
                {bar.ticker}
              </span>
              <span className="ask-chart-track" style={{ gridRow: i + 1 }}>
                <span className={bar.open ? "ask-chart-bar open" : "ask-chart-bar"} style={{ left: pct(bar.left), width: pct(bar.width) }} />
              </span>
            </Fragment>
          ))}
          <span className="ask-chart-axis" style={{ gridRow: bars.length + 1 }}>
            {ticks.map((tick, i) => (
              <span key={tick.year} className={ticks.length > 1 && i === ticks.length - 1 ? "last" : i === 0 ? "first" : undefined} style={{ left: pct(tick.at) }}>
                {tick.year}
              </span>
            ))}
          </span>
        </div>
        <figcaption>
          <ul className="ask-chart-legend">
            {chart.rows.map((row) => (
              <li key={row.id}>{chartRowText(row)}</li>
            ))}
          </ul>
          <p className="ask-source">From the years carved on each stone. No prices: the grounds keep none.</p>
        </figcaption>
      </figure>
    );
  },
});

const LastPost = defineComponent({
  name: "LastPost",
  description: DESCRIPTIONS.LastPost,
  props: lastPostProps,
  component: function LastPostView({ props }) {
    const grave = useGrave(props.graveId);
    const { carved } = useContext(HostDataContext);
    if (!grave) return null;
    return (
      <article className="ask-card ask-last" data-testid={`last-post-${grave.id}`}>
        <header className="ask-card-head">
          <p className="overline">Last words</p>
          <h4>{grave.ticker}</h4>
          <p className="ask-dates">The last words carved on its stone</p>
        </header>
        <EpitaphPlate text={grave.epitaph} />
        <p className="ask-source">
          No post from the project itself is on file. These words are the grounds' own, plot {grave.plot} of {carved}.
        </p>
        <a className="btn ask-action" href={`#plot-${grave.id}`}>
          <Icon name="find" />
          Read it on plot {grave.plot}
        </a>
      </article>
    );
  },
});

const Notice = defineComponent({
  name: "Notice",
  description: DESCRIPTIONS.Notice,
  props: noticeProps,
  component: function NoticeView({ props }) {
    const status = noticeStatus(props.kind);
    return (
      <div className={`ask-notice tone-${status.tone}`} data-testid={`notice-${props.kind}`}>
        <Icon name={status.icon} />
        <p>
          <strong>{status.word}.</strong> {NOTICE_TEXT[props.kind]}
        </p>
      </div>
    );
  },
});

const Grounds = defineComponent({
  name: "Grounds",
  description: DESCRIPTIONS.Grounds,
  props: groundsProps,
  component: function GroundsView({ props, renderNode }) {
    const host = useContext(HostDataContext);
    const graves = Object.values(host.graves);
    const title = titleText(props.title, graves);
    const view = { intent: host.intent, notice: host.notice, graves, carved: host.carved };
    const hero = heroFor(view);
    const stats = statsFor(view);
    const blocks: unknown[] = Array.isArray(props.blocks) ? props.blocks : [];
    const types = blocks.map((block) => (isElement(block) ? block.typeName : ""));
    const spans = blockSpans(types);
    return (
      <section className="ask-screen" aria-label={title}>
        <header className="ask-plate" data-testid="ask-plate">
          <div className="ask-plate-main">
            <p className="ask-plate-over">The grounds answer</p>
            <h3>{title}</h3>
            {hero.subject ? <p className="ask-plate-subject">{hero.subject}</p> : null}
          </div>
          <div className="ask-plate-side">
            <StatusPill status={hero.status} />
            {hero.figure ? (
              <p className="ask-figure">
                <span className="ask-figure-label">{hero.figure.label}</span>
                <span className="ask-figure-value">
                  {hero.figure.value}
                  {hero.figure.unit ? <span className="ask-figure-unit"> {hero.figure.unit}</span> : null}
                </span>
              </p>
            ) : null}
          </div>
        </header>
        {stats.length > 0 ? (
          <dl className="ask-stats" data-testid="ask-stats">
            {stats.map((stat) => (
              <div className="ask-stat" key={stat.label}>
                <dt>{stat.label}</dt>
                <dd title={stat.unit ? `${stat.value} ${stat.unit}` : stat.value}>
                  {stat.value}
                  {stat.unit ? <span> {stat.unit}</span> : null}
                </dd>
              </div>
            ))}
          </dl>
        ) : null}
        <div className="ask-blocks">
          {blocks.map((block, i) =>
            isElement(block) ? (
              <div className="ask-slot" key={i} data-span={spans[i]} data-block={types[i]}>
                {renderNode(block)}
              </div>
            ) : null,
          )}
        </div>
      </section>
    );
  },
});

export const gravesLibrary = createLibrary({
  root: "Grounds",
  components: [Grounds, Tombstone, Obituary, PlotsIndex, CollapseChart, LastPost, Notice],
  actions: ACTIONS,
});
