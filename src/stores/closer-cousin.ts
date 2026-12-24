/** The player's longest Closer Cousin streak, remembered in `localStorage`. */
import { atom } from 'nanostores';

const STORAGE_KEY = 'closer-cousin-best';

function savedBest(): number {
  if (typeof window === 'undefined') return 0;
  try {
    const saved = Number(localStorage.getItem(STORAGE_KEY));
    return Number.isInteger(saved) && saved > 0 ? saved : 0;
  } catch {
    return 0;
  }
}

/** The longest streak on this device; 0 until there is one. */
export const $bestStreak = atom(savedBest());

/** Keeps the streak if it is the longest yet. */
export function recordStreak(streak: number): void {
  if (streak <= $bestStreak.get()) return;
  $bestStreak.set(streak);
  try {
    localStorage.setItem(STORAGE_KEY, String(streak));
  } catch {
    /* Storage unavailable (private mode, blocked): the best lasts for this visit only. */
  }
}
