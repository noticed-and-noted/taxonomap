/** What The Long Way remembers in this browser: the run in progress, and the journal of everything met so far. */
import { atom } from 'nanostores';
import { JOURNEYS } from '~/lib/long-way/journeys';
import type { Game, JourneyId } from '~/lib/long-way/types';

/** One traveller's page of the journal. */
export interface JournalPage {
  runs: number;
  arrivals: number;
  best: number;
  /** Keys of the species met. */
  met: readonly number[];
}

export type Journal = Readonly<Partial<Record<JourneyId, Readonly<JournalPage>>>>;

const RUN_KEY = 'long-way-run';
const JOURNAL_KEY = 'long-way-journal';
/** Bump when a saved run no longer fits the rules. */
const RUN_VERSION = 2;

/** A saved value, or null if there is none, it is damaged, or storage is blocked. */
function read(key: string): unknown {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null');
  } catch {
    return null;
  }
}

function save(key: string, value: unknown): void {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage blocked or full: the game still plays, it just isn't remembered.
  }
}

const EMPTY_PAGE: JournalPage = { runs: 0, arrivals: 0, best: 0, met: [] };

export const $journal = atom<Journal>({});

/** Reads the journal; call once in the browser. */
export function loadJournal(): void {
  const saved = read(JOURNAL_KEY);
  if (saved && typeof saved === 'object') $journal.set(saved as Journal);
}

/** A traveller's page, blank if it has never set off. */
export const pageOf = (journal: Journal, journey: JourneyId): JournalPage => journal[journey] ?? EMPTY_PAGE;

/** Adds a finished run to the journal. */
export function recordRun(game: Game, score: number): void {
  const page = pageOf($journal.get(), game.journey);
  $journal.set({
    ...$journal.get(),
    [game.journey]: {
      runs: page.runs + 1,
      arrivals: page.arrivals + (game.ending?.kind === 'arrived' ? 1 : 0),
      best: Math.max(page.best, score),
      met: [...new Set([...page.met, ...game.met])],
    },
  });
  save(JOURNAL_KEY, $journal.get());
}

/** Keeps the run in progress, or forgets it with null. */
export const saveRun = (game: Game | null): void => save(RUN_KEY, game && { version: RUN_VERSION, game });

/** The run left unfinished last time, if it still fits the rules. */
export function savedRun(): Game | null {
  const saved = read(RUN_KEY) as { version?: number; game?: Game } | null;
  if (saved?.version !== RUN_VERSION || !saved.game) return null;
  return JOURNEYS.some((journey) => journey.id === saved.game!.journey) ? saved.game : null;
}
