import { Renderer, type ActionEvent } from "@openuidev/react-lang";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Icon } from "./icons";
import { gravesLibrary, HostDataContext, type HostData, type HostGrave } from "./library";
import { revealPlan } from "./reveal.mjs";

interface Answer {
  readonly mode: "live" | "replay";
  readonly reason: "replay_default" | "provider_unavailable" | "invalid_output" | null;
  readonly program: string;
  readonly facts: { readonly graves: Record<string, HostGrave>; readonly carved: number };
  readonly intent?: string;
  readonly notice?: string | null;
}

export const EXAMPLES = ["How did LUNA die?", "What was FTT's last post?", "Show me the graves from 2022", "Chart the graves from 2022", "Bury $FOO"] as const;
const MAX_QUESTION_CHARS = 500;
/** The counter appears once a question gets this close to the limit. */
const COUNTER_FROM = 400;
const PACE = { stepMs: 110, maxMs: 1500 } as const;
/** A skeleton only for answers slower than this, so a quick replay never flashes one. */
const SKELETON_AFTER_MS = 200;

/** Why a screen came from code. The badge always says Replay when no model built the screen. */
const REASONS: Readonly<Record<NonNullable<Answer["reason"]>, string>> = {
  replay_default: "code-built screen (no model call)",
  provider_unavailable: "code-built screen (the model was unavailable)",
  invalid_output: "code-built screen (the model's screen failed the checks)",
};

function isAnswer(value: unknown): value is Answer {
  const answer = value as Answer | null;
  return typeof answer?.program === "string" && (answer.mode === "live" || answer.mode === "replay") && typeof answer.facts?.graves === "object";
}

/** Scrolls to a stone the page already carved. The only thing a generated action can do. */
function showStone(event: ActionEvent, graves: Record<string, HostGrave>) {
  const graveId = (event.params as Record<string, unknown> | undefined)?.graveId;
  if (event.type !== "ShowStone" || typeof graveId !== "string" || !graves[graveId]) return;
  const plot = document.getElementById(`plot-${graveId}`);
  if (!plot) return;
  plot.classList.add("seen");
  plot.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "center" });
  plot.focus({ preventScroll: true });
}

/** The shape of an answer while it loads: plate, three plaques, a stone beside its words. */
function AnswerSkeleton() {
  return (
    <div className="ask-skeleton" aria-hidden="true" data-testid="ask-skeleton">
      <div className="sk sk-plate" />
      <div className="ask-stats">
        <div className="sk sk-stat" />
        <div className="sk sk-stat" />
        <div className="sk sk-stat" />
      </div>
      <div className="ask-blocks">
        <div className="ask-slot" data-span="4">
          <div className="sk sk-block" />
        </div>
        <div className="ask-slot" data-span="8">
          <div className="sk sk-block" />
        </div>
      </div>
    </div>
  );
}

export function AskPanel() {
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [asked, setAsked] = useState("");
  const [lastTried, setLastTried] = useState("");
  const [shown, setShown] = useState(0);
  const [busy, setBusy] = useState(false);
  const [slow, setSlow] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const request = useRef<AbortController | null>(null);

  const { lines, stepMs } = revealPlan(answer?.program ?? "", PACE);
  const streaming = answer !== null && shown < lines.length;
  const locked = busy || streaming;

  // Plays the validated program in statement by statement, so the screen builds up as OpenUI
  // streams. Blank lines are skipped and the whole reveal is capped, however it is formatted.
  useEffect(() => {
    if (!streaming) return;
    const timer = setTimeout(() => setShown((n) => n + 1), stepMs);
    return () => clearTimeout(timer);
  }, [streaming, shown, stepMs]);

  useEffect(() => {
    if (!busy) {
      setSlow(false);
      return;
    }
    const timer = setTimeout(() => setSlow(true), SKELETON_AFTER_MS);
    return () => clearTimeout(timer);
  }, [busy]);

  async function ask(text: string) {
    const trimmed = text.trim();
    if (trimmed === "" || trimmed.length > MAX_QUESTION_CHARS) return;
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    setError(null);
    setLastTried(trimmed);
    try {
      const response = await fetch("/ask", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ question: trimmed }),
        signal: controller.signal,
      });
      const body: unknown = await response.json().catch(() => null);
      // A newer question replaced this one while its answer was being read: drop it.
      if (request.current !== controller) return;
      if (!response.ok || !isAnswer(body)) {
        setError(response.status === 429 ? "Too many questions. Wait a minute and ask again." : "The grounds could not answer that. Try again, or ask another question.");
        return;
      }
      const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
      setAnswer(body);
      setAsked(trimmed);
      setShown(reduced ? revealPlan(body.program, PACE).lines.length : 1);
    } catch (caught) {
      if (request.current === controller && (caught as Error).name !== "AbortError") setError("The grounds could not be reached. Check the connection and try again.");
    } finally {
      if (request.current === controller) setBusy(false);
    }
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (locked) return;
    void ask(question);
  }

  const host: HostData = {
    graves: answer?.facts.graves ?? {},
    carved: answer?.facts.carved ?? 0,
    intent: typeof answer?.intent === "string" ? answer.intent : null,
    notice: typeof answer?.notice === "string" ? answer.notice : null,
  };
  const stoneCount = Object.keys(host.graves).length;
  const showSkeleton = busy && (slow || answer === null);

  return (
    <div className="ask-panel">
      <form className="ask-bar" onSubmit={onSubmit}>
        <label className="overline" htmlFor="ask-question">
          Ask the grounds a question
        </label>
        <div className="ask-bar-row">
          <input
            id="ask-question"
            className="field-input"
            value={question}
            onChange={(event) => setQuestion(event.target.value)}
            maxLength={MAX_QUESTION_CHARS}
            placeholder="How did this coin die?"
            autoComplete="off"
            aria-describedby={question.length >= COUNTER_FROM ? "ask-counter" : undefined}
          />
          <button type="submit" className="btn btn-primary" disabled={locked}>
            {busy ? "Digging…" : "Ask"}
          </button>
        </div>
        {question.length >= COUNTER_FROM ? (
          <p id="ask-counter" className="ask-counter">
            {question.length} / {MAX_QUESTION_CHARS} characters
          </p>
        ) : null}
      </form>
      <div className="ask-examples" role="group" aria-label="Example questions">
        {EXAMPLES.map((example) => (
          <button
            key={example}
            type="button"
            className="ask-chip"
            disabled={locked}
            onClick={() => {
              setQuestion(example);
              void ask(example);
            }}
          >
            {example}
          </button>
        ))}
      </div>
      {error ? (
        <div role="alert" className="ask-error">
          <Icon name="alert" />
          <p>
            <strong>Not answered.</strong> {error}
          </p>
          <button type="button" className="btn" onClick={() => void ask(lastTried)} disabled={busy}>
            Retry
          </button>
        </div>
      ) : null}
      <div className={busy ? "ask-answer is-busy" : "ask-answer"} aria-live="polite" aria-busy={locked}>
        {showSkeleton ? (
          <AnswerSkeleton />
        ) : answer ? (
          <>
            <div className="ask-context">
              <p className="ask-asked">
                <span className="overline">You asked</span> <q>{asked}</q>
              </p>
              <p className={`ask-badge mode-${answer.mode}`} data-testid="ask-mode">
                <Icon name={answer.mode === "live" ? "live" : "replay"} />
                <strong>{answer.mode === "live" ? "Live" : "Replay"}</strong>
                <span>· {answer.mode === "live" ? "the model chose and ordered these blocks" : REASONS[answer.reason ?? "replay_default"]}</span>
              </p>
            </div>
            <HostDataContext.Provider value={host}>
              <Renderer
                response={lines.slice(0, Math.max(shown, 1)).join("\n")}
                library={gravesLibrary}
                isStreaming={streaming}
                onAction={(event) => showStone(event, host.graves)}
              />
            </HostDataContext.Provider>
            <details className="ask-source-code">
              <summary>
                <Icon name="chevron" />
                View OpenUI Lang
                <span className="ask-source-meta">
                  {lines.length} statement{lines.length === 1 ? "" : "s"}
                </span>
              </summary>
              <p className="ask-source">
                Every name, date and epitaph comes from the curated stones ({stoneCount} sent with this answer). The program carries only grave ids and host keys.
              </p>
              <pre>
                <code>{answer.program}</code>
              </pre>
            </details>
          </>
        ) : (
          <div className="ask-empty" data-testid="ask-empty">
            <Icon name="buried" />
            <p>
              <strong>No question yet.</strong> Ask how a coin died, which stones fell in a year, the last words on a stone, or how long each one stood.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
