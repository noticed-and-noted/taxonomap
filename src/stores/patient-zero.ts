/** What Patient Zero remembers in this browser: the game in progress, and the most of the world each species held. */
import { atom } from 'nanostores';
import { INVADERS } from '~/lib/patient-zero/invaders';
import { peakShare } from '~/lib/patient-zero/score';
import type { Game, InvaderId } from '~/lib/patient-zero/types';

/** The best share of the world held with each species. */
export type Bests = Readonly<Partial<Record<InvaderId, number>>>;

const GAME_KEY = 'patient-zero-game';
const BESTS_KEY = 'patient-zero-bests';
/** Bump when a saved game no longer fits the rules or the world. */
const GAME_VERSION = 1;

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

export const $bests = atom<Bests>({});

/** Reads the bests; call once in the browser. */
export function loadBests(): void {
  const saved = read(BESTS_KEY);
  if (saved && typeof saved === 'object') $bests.set(saved as Bests);
}

/** Notes a finished game if it is the best yet with its species. */
export function recordGame(game: Game): void {
  const share = peakShare(game);
  if (share <= ($bests.get()[game.invader] ?? 0)) return;
  $bests.set({ ...$bests.get(), [game.invader]: share });
  save(BESTS_KEY, $bests.get());
}

/** Keeps the game in progress, or forgets it with null. */
export const saveGame = (game: Game | null): void => save(GAME_KEY, game && { version: GAME_VERSION, game });

/** The game left unfinished last time, if it still fits the rules. */
export function savedGame(): Game | null {
  const saved = read(GAME_KEY) as { version?: number; game?: Game } | null;
  if (saved?.version !== GAME_VERSION || !saved.game) return null;
  return INVADERS.some(({ id }) => id === saved.game!.invader) ? saved.game : null;
}
