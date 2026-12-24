/**
 * Range Reveal's games: the turns taken in each puzzle, and the days played for the streak. Kept in this browser
 * (`localStorage`), with no account; the puzzle showing is in the URL (`?puzzle=`) when it isn't today's.
 */
import { atom, computed } from 'nanostores';
import { gameStatus, type Guess } from '~/lib/range-reveal/guess';
import { puzzleNumberOn } from '~/lib/range-reveal/puzzles';
import { codecs, urlAtom } from './url-sync';

const STORAGE_KEY = 'range-reveal';

/** What is saved. */
export interface RangeRevealGames {
  /** The turns taken in each puzzle, by its number. */
  turns: Record<number, Guess[]>;
  /** The puzzles finished on their own day, which the streak counts. */
  finishedOnDay: number[];
}

const NO_GAMES: RangeRevealGames = { turns: {}, finishedOnDay: [] };

function readGames(): RangeRevealGames {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}') as Partial<RangeRevealGames> | null;
    return { ...NO_GAMES, ...saved };
  } catch {
    // Storage unavailable or its contents corrupt: start afresh.
    return NO_GAMES;
  }
}

function saveGames(games: RangeRevealGames): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(games));
  } catch {
    /* Storage unavailable: games last for this page view only. */
  }
}

/** Every game in this browser. */
export const $games = atom<RangeRevealGames>(readGames());

/** Today's puzzle number; `refreshToday` moves it on when a page is left open past midnight. */
export const $todayNumber = atom(puzzleNumberOn(new Date()));

/** Brings today's puzzle number up to date. */
export function refreshToday(): void {
  $todayNumber.set(puzzleNumberOn(new Date()));
}

/** The puzzle a link or the viewer asked for; null for today's. */
const $askedNumber = urlAtom<number | null>(codecs.int('puzzle', null, { scope: 'page', history: 'replace' }));

/** The puzzle showing: the one asked for, never one still to come. */
export const $puzzleNumber = computed([$askedNumber, $todayNumber], (asked, today) =>
  asked === null ? today : Math.min(Math.max(1, asked), today),
);

/** Shows a puzzle by its number. */
export function showPuzzle(puzzleNumber: number): void {
  $askedNumber.set(puzzleNumber === $todayNumber.get() ? null : puzzleNumber);
}

/** Adds a turn to a puzzle, noting the day once it finishes the day's own. */
export function takeTurn(puzzleNumber: number, guess: Guess): void {
  const { turns, finishedOnDay } = $games.get();
  const taken = [...(turns[puzzleNumber] ?? []), guess];
  const isDayFinished = puzzleNumber === $todayNumber.get() && gameStatus(taken) !== 'playing';
  const games = {
    turns: { ...turns, [puzzleNumber]: taken },
    finishedOnDay: isDayFinished ? [...finishedOnDay, puzzleNumber] : finishedOnDay,
  };
  $games.set(games);
  saveGames(games);
}

/** Days between plays that keep a streak going: one missed day is forgiven. */
const MAX_DAYS_BETWEEN = 2;

/** The days played in a row up to today, win or lose. A single missed day doesn't end it, but doesn't count. */
export function streakOf(finishedOnDay: readonly number[], today: number): number {
  let streak = 0;
  let last = today;
  for (const day of [...finishedOnDay].reverse()) {
    if (last - day > MAX_DAYS_BETWEEN) break;
    streak++;
    last = day;
  }
  return streak;
}

/** The player's figures: puzzles finished, those solved, and the streak. */
export const $playerStats = computed([$games, $todayNumber], ({ turns, finishedOnDay }, today) => {
  const outcomes = Object.values(turns).map(gameStatus);
  return {
    finished: outcomes.filter((outcome) => outcome !== 'playing').length,
    solved: outcomes.filter((outcome) => outcome === 'won').length,
    streak: streakOf(finishedOnDay, today),
  };
});
