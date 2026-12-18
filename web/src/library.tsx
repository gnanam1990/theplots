import { createLibrary, defineComponent, useTriggerAction } from "@openuidev/react-lang";
import { createContext, useContext } from "react";
import { ACTIONS, DESCRIPTIONS, groundsProps, noticeProps, obituaryProps, plotsIndexProps, titleText, tombstoneProps } from "../../ask/spec.mjs";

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
}

export const HostDataContext = createContext<HostData>({ graves: {}, carved: 0 });

type NoticeKind = (typeof import("../../ask/spec.mjs").NOTICE_KINDS)[number];

/** The host's own sentences. The model picks a kind and never writes this text. */
export const NOTICE_TEXT: Readonly<Record<NoticeKind, string>> = {
  not_buried: "That coin has no plot here. Nothing is carved until it is buried.",
  living: "The grounds never carve a living project, so there is no stone to show.",
  no_advice: "The grounds keep epitaphs, not forecasts. No prices, predictions or trading advice here.",
  no_people: "The grounds never name a person. Only the coin gets a stone.",
  no_record: "The grounds keep only the stone: its name, its dates and its epitaph. No price history or last post is on file.",
  no_year: "No stone in the grounds carries that year of death.",
  help: "Ask how a coin died, or which graves fell in a year. Try “How did LUNA die?”",
};

const C = { stone: "#C9C2B4", lit: "#D8D1C4", groove: "#4A4339", catch: "#8C8476", edge: "#9A9284", earth: "#231F1A", mound: "#2C2721" };

function Carved({ y, text, size, weight, spacing }: { y: number; text: string; size: number; weight: number; spacing: number }) {
  const depth = Math.max(2, size * 0.035);
  const common = { x: 300, textAnchor: "middle" as const, fontFamily: "'Cinzel',Georgia,serif", fontSize: size, fontWeight: weight, letterSpacing: spacing };
  return (
    <>
      <text {...common} y={y + depth} fill={C.catch}>
        {text}
      </text>
      <text {...common} y={y} fill={C.groove}>
        {text}
      </text>
    </>
  );
}

/** The same headstone the page draws, as React. */
function Headstone({ ticker, dates }: { ticker: string; dates: string }) {
  const cx = 300, base = 472, hw = 190, top = 120, sh = top + hw, ihw = hw - 28, ish = sh + 11;
  const size = ticker.length <= 8 ? 62 : 44;
  return (
    <svg viewBox="0 0 600 520" role="img" aria-label={`${ticker}, ${dates}`}>
      <rect x="0" y="470" width="600" height="50" fill={C.earth} />
      <ellipse cx="300" cy="474" rx="200" ry="15" fill={C.mound} />
      <path d={`M${cx - hw} ${base} L${cx - hw} ${sh} A${hw} ${hw} 0 0 1 ${cx + hw} ${sh} L${cx + hw} ${base} Z`} fill={C.stone} />
      <path d={`M${cx - hw} ${base} L${cx - hw} ${sh} A${hw} ${hw} 0 0 1 ${cx} ${top} L${cx} ${base} Z`} fill={C.lit} />
      <path d={`M${cx - ihw} ${base} L${cx - ihw} ${ish} A${ihw} ${ihw} 0 0 1 ${cx + ihw} ${ish} L${cx + ihw} ${base}`} fill="none" stroke={C.edge} strokeWidth="2.2" opacity="0.7" />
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

const Tombstone = defineComponent({
  name: "Tombstone",
  description: DESCRIPTIONS.Tombstone,
  props: tombstoneProps,
  component: function TombstoneView({ props }) {
    const grave = useGrave(props.graveId);
    const trigger = useTriggerAction();
    if (!grave) return null;
    return (
      <figure className="ask-stone" data-testid={`tombstone-${grave.id}`}>
        <Headstone ticker={grave.ticker} dates={grave.dates} />
        <figcaption>{grave.epitaph}</figcaption>
        {props.onShow ? (
          <button type="button" className="ask-link" onClick={() => trigger("Show", undefined, props.onShow)}>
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
      <article className="ask-obit" data-testid={`obituary-${grave.id}`}>
        <h4>{grave.ticker}</h4>
        <p className="ask-dates">Carved {grave.dates}</p>
        <p>{lifespanText(grave)}</p>
        <blockquote>“{grave.epitaph}”</blockquote>
        <p className="ask-source">
          Plot {grave.plot} of {carved} · the curated stone, word for word
        </p>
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
      <div className="ask-index" data-testid="plots-index">
        <p className="ask-count">
          {rows.length} stone{rows.length === 1 ? "" : "s"}
        </p>
        <ul>
          {rows.map((grave) => (
            <li key={grave.id}>
              <a href={`#plot-${grave.id}`}>{grave.ticker}</a>
              <span className="ask-dates">{grave.dates}</span>
              <span className="ask-epitaph">{grave.epitaph}</span>
            </li>
          ))}
        </ul>
      </div>
    );
  },
});

const Notice = defineComponent({
  name: "Notice",
  description: DESCRIPTIONS.Notice,
  props: noticeProps,
  component: function NoticeView({ props }) {
    return (
      <p className="ask-notice" data-testid={`notice-${props.kind}`}>
        {NOTICE_TEXT[props.kind]}
      </p>
    );
  },
});

const Grounds = defineComponent({
  name: "Grounds",
  description: DESCRIPTIONS.Grounds,
  props: groundsProps,
  component: function GroundsView({ props, renderNode }) {
    const { graves } = useContext(HostDataContext);
    const title = titleText(props.title, Object.values(graves));
    return (
      <section className="ask-screen" aria-label={title}>
        <h3>{title}</h3>
        <div className="ask-blocks">{renderNode(props.blocks)}</div>
      </section>
    );
  },
});

export const gravesLibrary = createLibrary({
  root: "Grounds",
  components: [Grounds, Tombstone, Obituary, PlotsIndex, Notice],
  actions: ACTIONS,
});
