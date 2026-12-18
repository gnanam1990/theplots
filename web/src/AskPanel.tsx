import { Renderer, type ActionEvent } from "@openuidev/react-lang";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { gravesLibrary, HostDataContext, type HostData, type HostGrave } from "./library";
import { revealPlan } from "./reveal.mjs";

interface Answer {
  readonly mode: "live" | "replay";
  readonly reason: "replay_default" | "provider_unavailable" | "invalid_output" | null;
  readonly program: string;
  readonly facts: { readonly graves: Record<string, HostGrave>; readonly carved: number };
}

export const EXAMPLES = ["How did LUNA die?", "What was FTT's last post?", "Show me the graves from 2022", "Chart the graves from 2022", "Bury $FOO"] as const;
const MAX_QUESTION_CHARS = 500;
const PACE = { stepMs: 110, maxMs: 1500 } as const;

const REASONS: Readonly<Record<NonNullable<Answer["reason"]>, string>> = {
  replay_default: "Replay · screen built in code, no model call",
  provider_unavailable: "Replay · the model was unavailable, so code built this screen",
  invalid_output: "Replay · the model's screen failed the checks, so code built this one",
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

export function AskPanel() {
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [shown, setShown] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const request = useRef<AbortController | null>(null);

  const { lines, stepMs } = revealPlan(answer?.program ?? "", PACE);
  const streaming = answer !== null && shown < lines.length;

  // Plays the validated program in statement by statement, so the screen builds up as OpenUI
  // streams. Blank lines are skipped and the whole reveal is capped, however it is formatted.
  useEffect(() => {
    if (!streaming) return;
    const timer = setTimeout(() => setShown((n) => n + 1), stepMs);
    return () => clearTimeout(timer);
  }, [streaming, shown, stepMs]);

  async function ask(text: string) {
    const trimmed = text.trim();
    if (trimmed === "" || trimmed.length > MAX_QUESTION_CHARS) return;
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    setError(null);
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
        setError(response.status === 429 ? "Too many questions. Wait a minute and ask again." : "The grounds could not answer that. Try another question.");
        return;
      }
      const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
      setAnswer(body);
      setShown(reduced ? revealPlan(body.program, PACE).lines.length : 1);
    } catch (caught) {
      if (request.current === controller && (caught as Error).name !== "AbortError") setError("The grounds could not be reached. Try again.");
    } finally {
      if (request.current === controller) setBusy(false);
    }
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    void ask(question);
  }

  const host: HostData = { graves: answer?.facts.graves ?? {}, carved: answer?.facts.carved ?? 0 };

  return (
    <div className="ask-panel">
      <form className="form ask-form" onSubmit={onSubmit}>
        <input
          value={question}
          onChange={(event) => setQuestion(event.target.value)}
          maxLength={MAX_QUESTION_CHARS}
          placeholder="How did this coin die?"
          aria-label="Ask the grounds a question"
        />
        <button type="submit" disabled={busy}>
          {busy ? "Digging…" : "Ask"}
        </button>
      </form>
      <div className="ask-examples" aria-label="Example questions">
        {EXAMPLES.map((example) => (
          <button
            key={example}
            type="button"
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
        <p role="alert" className="ask-error">
          {error}
        </p>
      ) : null}
      {answer ? (
        <div className="ask-answer" aria-live="polite" aria-busy={streaming}>
          <p className="ask-mode" data-testid="ask-mode">
            {answer.mode === "live" ? "Live · the model chose and ordered these blocks" : REASONS[answer.reason ?? "replay_default"]}
            <span> · every name, date and epitaph comes from the curated stones</span>
          </p>
          <HostDataContext.Provider value={host}>
            <Renderer
              response={lines.slice(0, Math.max(shown, 1)).join("\n")}
              library={gravesLibrary}
              isStreaming={streaming}
              onAction={(event) => showStone(event, host.graves)}
            />
          </HostDataContext.Provider>
          <details className="ask-source-code">
            <summary>View OpenUI Lang</summary>
            <pre>
              <code>{answer.program}</code>
            </pre>
          </details>
        </div>
      ) : null}
    </div>
  );
}
