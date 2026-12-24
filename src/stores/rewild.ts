/** What Rewild remembers in this browser: the run in progress, and the best score in each valley. */
import { atom } from 'nanostores';
import { RULES_VERSION, type SavedRun } from '~/lib/rewild/link';
import type { ValleyId } from '~/lib/rewild/types';

const RUN_KEY = 'rewild-run';
const BEST_KEY = 'rewild-best';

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

export type BestScores = Readonly<Partial<Record<ValleyId, number>>>;

export const $bestScores = atom<BestScores>({});

/** Reads the best scores; call once in the browser. */
export function loadBestScores(): void {
  const saved = read(BEST_KEY);
  if (saved && typeof saved === 'object') $bestScores.set(saved as BestScores);
}

/** Keeps a score if it beats the valley's best. */
export function recordScore(valley: ValleyId, score: number): void {
  if (score <= ($bestScores.get()[valley] ?? 0)) return;
  $bestScores.set({ ...$bestScores.get(), [valley]: score });
  save(BEST_KEY, $bestScores.get());
}

/** Keeps the run in progress, or forgets it with null. */
export const saveRun = (run: SavedRun | null): void => save(RUN_KEY, run && { version: RULES_VERSION, ...run });

/** The run left unfinished last time, if it was played by the same rules. */
export function savedRun(): SavedRun | null {
  const saved = read(RUN_KEY) as (SavedRun & { version: number }) | null;
  if (saved?.version !== RULES_VERSION) return null;
  const { valley, seed, name, moves } = saved;
  return { valley, seed, name, moves };
}
