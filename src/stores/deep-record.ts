/** Deep Record's dive in progress, the player's history and their timer choice, remembered per browser. */
import { atom } from 'nanostores';
import type { Dive, DiveHistory } from '~/lib/deep-record/dive';

export const DIVE_KEY = 'deep-record-dive';
export const HISTORY_KEY = 'deep-record-history';
export const UNTIMED_KEY = 'deep-record-untimed';

function read<Value>(key: string): Value | null {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null') as Value | null;
  } catch {
    // Storage blocked, or a value this version can't read: start afresh.
    return null;
  }
}

function write(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* Storage unavailable (private mode, blocked): the dive lasts until the page closes. */
  }
}

export const $dive = atom<Dive | null>(null);
export const $diveHistory = atom<DiveHistory | null>(null);
/** Whether to play without the clock. */
export const $isUntimed = atom(false);

/** Loads what this browser remembers. Call once the page is live, as the server has no storage. */
export function restoreDeepRecord(): void {
  $dive.set(read<Dive>(DIVE_KEY));
  $diveHistory.set(read<DiveHistory>(HISTORY_KEY));
  $isUntimed.set(read<boolean>(UNTIMED_KEY) === true);
}

/** Saves the dive as it stands. */
export function saveDive(dive: Dive): void {
  $dive.set(dive);
  write(DIVE_KEY, dive);
}

/** Saves the player's history. */
export function saveHistory(history: DiveHistory): void {
  $diveHistory.set(history);
  write(HISTORY_KEY, history);
}

/** Turns the clock off or on for the next dive. */
export function setUntimed(isUntimed: boolean): void {
  $isUntimed.set(isUntimed);
  write(UNTIMED_KEY, isUntimed);
}
