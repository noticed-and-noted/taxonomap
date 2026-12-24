/** Mystery Hex's round and the viewer's record at it, kept in this browser only. */
import { atom } from 'nanostores';
import type { Place } from '~/lib/mystery-hex/geo';
import type { RoundStatus } from '~/lib/mystery-hex/round';

const ROUND_KEY = 'mystery-hex-round';
const RECORD_KEY = 'mystery-hex-record';
/** Days between two rounds that still count as in a row: one missed day is forgiven. */
const STREAK_GAP_DAYS = 2;

interface SavedRound {
  number: number;
  guesses: Place[];
}

/** How the viewer has done so far. */
export interface PlayerRecord {
  played: number;
  found: number;
  /** Rounds finished in a row. */
  streak: number;
  /** The last puzzle finished, so a reload never counts it twice. */
  lastNumber: number;
}

const NEW_RECORD: PlayerRecord = { played: 0, found: 0, streak: 0, lastNumber: 0 };

/** The guesses made at today's puzzle. */
export const $guesses = atom<readonly Place[]>([]);
/** The viewer's record. */
export const $playerRecord = atom<PlayerRecord>(NEW_RECORD);

function read<Value>(key: string): Value | null {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null') as Value | null;
  } catch {
    // Storage unavailable, or not ours to read: treated as a first visit.
    return null;
  }
}

function write(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* Storage unavailable: the round lasts for this page view only. */
  }
}

/** Takes up a puzzle where the viewer left it, or starts it. */
export function openRound(number: number): void {
  const saved = read<SavedRound>(ROUND_KEY);
  $guesses.set(saved?.number === number && Array.isArray(saved.guesses) ? saved.guesses : []);
  $playerRecord.set({ ...NEW_RECORD, ...read<Partial<PlayerRecord>>(RECORD_KEY) });
}

/** Adds a guess to a puzzle's round. */
export function addGuess(number: number, guess: Place): void {
  $guesses.set([...$guesses.get(), guess]);
  write(ROUND_KEY, { number, guesses: $guesses.get() });
}

/** Counts a finished round, once. */
export function countRound(number: number, status: Exclude<RoundStatus, 'playing'>): void {
  const record = $playerRecord.get();
  if (record.lastNumber === number) return;
  const isInARow = record.streak > 0 && number - record.lastNumber <= STREAK_GAP_DAYS;
  $playerRecord.set({
    played: record.played + 1,
    found: record.found + (status === 'found' ? 1 : 0),
    streak: isInARow ? record.streak + 1 : 1,
    lastNumber: number,
  });
  write(RECORD_KEY, $playerRecord.get());
}
