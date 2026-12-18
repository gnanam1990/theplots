import type { ReactElement } from "react";

/*
 * Line icons drawn in the page's own stroke, so status never rests on colour alone: every
 * status shows one of these beside its word. Decorative, so hidden from assistive tech.
 */
const PATHS: Readonly<Record<string, ReactElement>> = {
  // a headstone
  buried: (
    <>
      <path d="M6 21V10a6 6 0 0 1 12 0v11" />
      <path d="M4 21h16" />
      <path d="M10 12h4" />
    </>
  ),
  // a headstone whose top is not yet closed
  open: (
    <>
      <path d="M6 21V10a6 6 0 0 1 9-5.2" />
      <path d="M18 10v11" />
      <path d="M4 21h16" />
    </>
  ),
  // a sprout: the year a coin was born
  born: (
    <>
      <path d="M12 21v-9" />
      <path d="M12 12c0-4 3-6 7-6 0 4-3 6-7 6z" />
      <path d="M12 15c0-3-2.5-5-6-5 0 3 2.5 5 6 5z" />
    </>
  ),
  // a marker: where the stone stands in the grounds
  plot: (
    <>
      <path d="M12 21s-6-5.5-6-10a6 6 0 0 1 12 0c0 4.5-6 10-6 10z" />
      <circle cx="12" cy="11" r="2" />
    </>
  ),
  stones: (
    <>
      <path d="M3 21v-7a4 4 0 0 1 8 0v7" />
      <path d="M13 21v-9a4 4 0 0 1 8 0v9" />
      <path d="M2 21h20" />
    </>
  ),
  refused: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="m5.7 5.7 12.6 12.6" />
    </>
  ),
  missing: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6v.6" />
      <path d="M12 17h.01" />
    </>
  ),
  guide: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="m15.5 8.5-2 5-5 2 2-5z" />
    </>
  ),
  find: (
    <>
      <path d="M12 4v14" />
      <path d="m6 12 6 6 6-6" />
    </>
  ),
  replay: (
    <>
      <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
      <path d="M3 3v5h5" />
    </>
  ),
  live: (
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="M6.3 6.3a8 8 0 0 0 0 11.4M17.7 17.7a8 8 0 0 0 0-11.4" />
    </>
  ),
  alert: (
    <>
      <path d="M12 3 2 20h20z" />
      <path d="M12 10v4" />
      <path d="M12 17h.01" />
    </>
  ),
  chevron: <path d="m9 6 6 6-6 6" />,
};

export type IconName = keyof typeof PATHS;

export function Icon({ name }: { name: string }) {
  return (
    <svg className="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      {PATHS[name] ?? PATHS.missing}
    </svg>
  );
}

/** A status: always an icon and a word, tinted by tone. */
export function StatusPill({ status }: { status: { tone: string; word: string; icon: string } }) {
  return (
    <span className={`ask-pill tone-${status.tone}`} data-testid="ask-status">
      <Icon name={status.icon} />
      {status.word}
    </span>
  );
}
