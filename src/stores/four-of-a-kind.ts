/**
 * Four of a Kind's memory: today's guesses and the streak, in `localStorage` (no account, nothing sent anywhere), and
 * `?board=` in the URL, which opens any board to try without touching either.
 */
import { atom } from 'nanostores';
import { GROUP_SIZE, labelsOf, type Board } from '~/lib/play/four-of-a-kind';
import { codecs, urlAtom } from './url-sync';

const GAME_KEY = 'four-of-a-kind-game';
const RECORD_KEY = 'four-of-a-kind-record';

/** A streak carries on over one missed day. */
const STREAK_GAP = 2;

/** The board asked for by number; null plays today's. */
export const $trialBoard = urlAtom({
  ...codecs.int('board', null, { history: 'replace' }),
  parse: (raw) => (/^[1-9]\d{0,3}$/.test(raw) ? Number(raw) : undefined),
});

/** The days finished so far. */
export interface PlayRecord {
  /** The last board finished; 0 before the first. */
  lastBoard: number;
  streak: number;
  played: number;
  solved: number;
}

const NO_RECORD: PlayRecord = { lastBoard: 0, streak: 0, played: 0, solved: 0 };

/** A stored value; null when there is none, or it or the storage can't be read. */
function readStored(key: string): unknown {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null');
  } catch {
    return null;
  }
}

function store(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* Storage unavailable (private mode, blocked): the game lasts as long as the page. */
  }
}

function readRecord(): PlayRecord {
  const saved = (readStored(RECORD_KEY) ?? {}) as Partial<Record<keyof PlayRecord, unknown>>;
  const isWhole = Object.keys(NO_RECORD).every((field) => Number.isInteger(saved[field as keyof PlayRecord]));
  return isWhole ? (saved as PlayRecord) : NO_RECORD;
}

/** The days finished so far. */
export const $playRecord = atom<PlayRecord>(readRecord());

/** The guesses saved for a board; none when they are for another, or no longer match its labels. */
export function savedGuesses(board: Board, boardNumber: number): string[][] {
  const saved = readStored(GAME_KEY) as { boardNumber?: unknown; guesses?: unknown } | null;
  if (saved?.boardNumber !== boardNumber || !Array.isArray(saved.guesses)) return [];
  const labels = labelsOf(board);
  const isGuess = (guess: unknown): guess is string[] =>
    Array.isArray(guess) && guess.length === GROUP_SIZE && guess.every((label) => labels.includes(label as string));
  return saved.guesses.every(isGuess) ? saved.guesses : [];
}

/** Saves a board's guesses, in place of the last board's. */
export function saveGuesses(boardNumber: number, guesses: readonly (readonly string[])[]): void {
  store(GAME_KEY, { boardNumber, guesses });
}

/** Counts a finished board, once. */
export function recordFinished(boardNumber: number, isSolved: boolean): void {
  const record = $playRecord.get();
  if (boardNumber <= record.lastBoard) return;
  const isCarriedOn = record.lastBoard > 0 && boardNumber - record.lastBoard <= STREAK_GAP;
  const next = {
    lastBoard: boardNumber,
    streak: isCarriedOn ? record.streak + 1 : 1,
    played: record.played + 1,
    solved: record.solved + (isSolved ? 1 : 0),
  };
  $playRecord.set(next);
  store(RECORD_KEY, next);
}
