/** Which dive a day has, how a dive is remembered, and the streak and message it ends in. */
import { full } from '~/lib/format';
import { DAY } from '~/lib/util/time';
import { DEEPEST_ANSWER_M } from './depth';
import { THEMES, type Question } from './questions';

/** A finished question. */
export interface DiveResult {
  questionId: string;
  depth: number;
  /** The answer given; null when time ran out or the question was skipped. */
  answer: { key: number; name: string; scientificName: string; records: number } | null;
}

/** One day's dive, as far as it has got. */
export interface Dive {
  number: number;
  /** Played without the clock. */
  isUntimed: boolean;
  results: readonly DiveResult[];
}

/** A player's dives over time. */
export interface DiveHistory {
  lastDive: number;
  streak: number;
  deepest: number;
}

/** The day of dive 1, as UTC midnight of its date. */
const FIRST_DIVE_DAY = Date.UTC(2026, 11, 24);

/** Days between dives that keep a streak going: one day may be missed. */
const MAX_STREAK_GAP = 2;

/** The number of a day's dive. The day is the player's own, so the dive changes at their midnight. */
export function diveNumber(today = new Date()): number {
  const date = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  return (date - FIRST_DIVE_DAY) / DAY + 1;
}

/** `value` wrapped into 0 to `size` - 1, for a clock set before the first dive too. */
const wrap = (value: number, size: number) => ((value % size) + size) % size;

/**
 * A dive's questions, one from each theme. Every question comes up once per round; each round then shifts the
 * themes against each other, so the same five don't meet again.
 */
export function diveQuestions(number: number): Question[] {
  const roundLength = THEMES[0]!.length;
  const round = Math.floor((number - 1) / roundLength);
  return THEMES.map((questions, theme) => questions[wrap(number - 1 + round * theme, roundLength)]!);
}

/** Metres dived so far. */
export function totalDepth(results: readonly DiveResult[]): number {
  return results.reduce((total, { depth }) => total + depth, 0);
}

/**
 * The history with a finished dive added. A dive already counted changes nothing.
 * @param history The dives before it, or null for the first.
 */
export function recordDive(history: DiveHistory | null, number: number, depth: number): DiveHistory {
  if (!history) return { lastDive: number, streak: 1, deepest: depth };
  if (number <= history.lastDive) return history;
  const isKept = number - history.lastDive <= MAX_STREAK_GAP;
  return {
    lastDive: number,
    streak: isKept ? history.streak + 1 : 1,
    deepest: Math.max(history.deepest, depth),
  };
}

/** Markers for the shared result, from an answer near the surface to one on the seabed. */
const DEPTH_MARKERS = ['🦆', '🐟', '🦑', '🦀'] as const;
const MISS_MARKER = '🫧';

/** A result as one emoji, which gives away how deep it went but not the answer. */
function marker({ answer, depth }: DiveResult): string {
  if (!answer) return MISS_MARKER;
  const step = Math.floor((depth / DEEPEST_ANSWER_M) * DEPTH_MARKERS.length);
  return DEPTH_MARKERS[Math.min(step, DEPTH_MARKERS.length - 1)]!;
}

/**
 * The result to paste into a chat, free of spoilers.
 * @param url Where to play.
 */
export function shareText(dive: Dive, url: string): string {
  const title = `Deep Record #${dive.number}: ${full(totalDepth(dive.results))} m${dive.isUntimed ? ' (no timer)' : ''}`;
  return [title, dive.results.map(marker).join(''), url].join('\n');
}
