/**
 * How the player is doing at Year Zero: today's rounds so far, and their streak. Kept only in this browser's
 * `localStorage`, so there is no account and nothing is sent anywhere.
 */
import { atom } from 'nanostores';
import { ROUNDS_PER_DAY } from '~/lib/year-zero/daily';
import { totalPoints, type PlayedRound } from '~/lib/year-zero/scoring';

const STORAGE_KEY = 'year-zero';
/** Days from one finished game to the next that keep a streak going: one day can be missed. */
const STREAK_GAP_DAYS = 2;

/** What is remembered between visits. */
export interface YearZeroProgress {
  /** The game the rounds belong to. */
  game: number;
  rounds: readonly PlayedRound[];
  /** The clue is showing for the round being played, so a reload doesn't win its points back. */
  hasClue: boolean;
  /** The last game finished; 0 for none yet. */
  lastFinished: number;
  streak: number;
  gamesFinished: number;
  bestPoints: number;
}

const NEW_PLAYER: YearZeroProgress = {
  game: 0,
  rounds: [],
  hasClue: false,
  lastFinished: 0,
  streak: 0,
  gamesFinished: 0,
  bestPoints: 0,
};

const isRound = (value: unknown): value is PlayedRound => {
  const round = value as Partial<PlayedRound> | null;
  return Number.isInteger(round?.guess) && Number.isInteger(round?.stopYear) && typeof round?.usedClue === 'boolean';
};

/** The progress saved earlier, or a new player's when there is none or it can't be read. */
function savedProgress(): YearZeroProgress {
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}') as Partial<YearZeroProgress> | null;
    const count = (key: 'game' | 'lastFinished' | 'streak' | 'gamesFinished' | 'bestPoints') =>
      Number.isInteger(stored?.[key]) ? stored![key]! : 0;
    const rounds = Array.isArray(stored?.rounds) ? stored.rounds.filter(isRound).slice(0, ROUNDS_PER_DAY) : [];
    return {
      game: count('game'),
      rounds,
      hasClue: stored?.hasClue === true,
      lastFinished: count('lastFinished'),
      streak: count('streak'),
      gamesFinished: count('gamesFinished'),
      bestPoints: count('bestPoints'),
    };
  } catch {
    // Storage blocked or a corrupt value: start afresh.
    return NEW_PLAYER;
  }
}

export const $yearZero = atom<YearZeroProgress>(NEW_PLAYER);

function save(progress: YearZeroProgress) {
  $yearZero.set(progress);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    /* Storage unavailable (private mode, blocked): progress lasts for this page view only. */
  }
}

/** Opens a day's game: carries on with it if it was started earlier, else starts its first round. */
export function openGame(game: number): void {
  const saved = savedProgress();
  $yearZero.set(saved.game === game ? saved : { ...saved, game, rounds: [], hasClue: false });
}

/** Shows the clue for the round being played. */
export function takeClue(): void {
  save({ ...$yearZero.get(), hasClue: true });
}

/** Whether a streak survives to `game`, with at most one day missed since the last game finished. */
const isStreakAlive = ({ lastFinished }: YearZeroProgress, game: number) =>
  lastFinished > 0 && game - lastFinished <= STREAK_GAP_DAYS;

/** The streak as it stands on the open game's day: 0 once more than one day has been missed. */
export const currentStreak = (progress: YearZeroProgress): number =>
  isStreakAlive(progress, progress.game) ? progress.streak : 0;

/** Records a guess, and the finished game with its last round. */
export function playRound(guess: number, stopYear: number): void {
  const progress = $yearZero.get();
  const rounds = [...progress.rounds, { guess, stopYear, usedClue: progress.hasClue }];
  const next = { ...progress, rounds, hasClue: false };
  if (rounds.length < ROUNDS_PER_DAY) {
    save(next);
    return;
  }
  save({
    ...next,
    lastFinished: progress.game,
    streak: currentStreak(progress) + 1,
    gamesFinished: progress.gamesFinished + 1,
    bestPoints: Math.max(progress.bestPoints, totalPoints(rounds)),
  });
}
