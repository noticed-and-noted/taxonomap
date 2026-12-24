/** What Real or Ridiculous remembers between visits, in `localStorage`: the day's answers, the days in a row and the best run. */
import { DAILY_NAMES, scoreOf, type GameMode, type Outcome } from './game';

const STORAGE_KEY = 'real-or-ridiculous';
const OUTCOMES: readonly unknown[] = ['right', 'wrong', 'late'] satisfies Outcome[];

export interface Progress {
  /** The last puzzle played, and how each name in it went so far. */
  puzzle: number;
  outcomes: Outcome[];
  /** Puzzles finished on consecutive days, up to `streakPuzzle`. */
  streak: number;
  streakPuzzle: number;
  /** Most names called right in a row in Sudden death. */
  best: number;
}

const NOTHING_YET: Progress = { puzzle: 0, outcomes: [], streak: 0, streakPuzzle: 0, best: 0 };

const isCount = (value: unknown): value is number => Number.isInteger(value) && (value as number) >= 0;

/** Whether what was stored is progress this version can read. */
function isProgress(stored: unknown): stored is Progress {
  if (typeof stored !== 'object' || stored === null) return false;
  const { puzzle, outcomes, streak, streakPuzzle, best } = stored as Partial<Record<keyof Progress, unknown>>;
  return (
    [puzzle, streak, streakPuzzle, best].every(isCount) &&
    Array.isArray(outcomes) &&
    outcomes.length <= DAILY_NAMES &&
    outcomes.every((outcome) => OUTCOMES.includes(outcome))
  );
}

/**
 * The saved progress as it stands on a puzzle's day: an earlier day's answers are cleared, and a streak with a day
 * missed is over.
 */
export function loadProgress(puzzle: number): Progress {
  let saved = NOTHING_YET;
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null');
    if (isProgress(stored)) saved = stored;
  } catch {
    /* Storage unavailable or not ours: start afresh. */
  }
  return {
    ...saved,
    puzzle,
    outcomes: saved.puzzle === puzzle ? saved.outcomes : [],
    streak: saved.streakPuzzle >= puzzle - 1 ? saved.streak : 0,
  };
}

/** Saves progress for the next visit. */
export function saveProgress(progress: Progress): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    /* Storage unavailable (private mode, blocked): the game still plays, and is forgotten after. */
  }
}

/**
 * Progress after a name is answered. The last of the day's ten adds the day to the streak; Sudden death only ever
 * raises the best run.
 * @param outcomes How every name in the game went, the new one last.
 */
export function withOutcomes(progress: Progress, mode: GameMode, outcomes: Outcome[]): Progress {
  if (mode === 'sudden-death') return { ...progress, best: Math.max(progress.best, scoreOf(outcomes)) };
  if (outcomes.length < DAILY_NAMES) return { ...progress, outcomes };
  return { ...progress, outcomes, streak: progress.streak + 1, streakPuzzle: progress.puzzle };
}
