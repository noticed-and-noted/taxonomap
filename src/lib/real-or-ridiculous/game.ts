/**
 * The rules of Real or Ridiculous: which names are dealt, how long each stays up, and how a game is scored and shared.
 * Two games: Today's ten, the same ten names for everyone each day, and Sudden death, which ends at the first mistake.
 */
import { MADE_UP_NAMES, REAL_NAMES, type MadeUpName, type RealName } from './names';

/** A name put to the player; only a real one has a species. */
export type NameCard = ({ isReal: true } & RealName) | ({ isReal: false } & MadeUpName);

/** How one name went. */
export type Outcome = 'right' | 'wrong' | 'late';

export type GameMode = 'daily' | 'sudden-death';

/** A random source: each call gives a number from 0 up to 1, as Math.random does. */
export type RandomSource = () => number;

export const DAILY_NAMES = 10;
export const DAILY_SECONDS = 7;

/** The day of puzzle number 1. */
const FIRST_DAY = Date.UTC(2026, 11, 24);
const DAY_MS = 24 * 3600 * 1000;

const SUDDEN_DEATH_SECONDS = 7;
const SUDDEN_DEATH_FEWEST_SECONDS = 3;
/** Names survived for each second taken off the clock. */
const NAMES_PER_SECOND_LOST = 5;

const ALL_CARDS: readonly NameCard[] = [
  ...REAL_NAMES.map((name) => ({ isReal: true as const, ...name })),
  ...MADE_UP_NAMES.map((name) => ({ isReal: false as const, ...name })),
];

/** Days before a daily name can come round again: every name is dealt once, less a remainder too small for a day. */
const DAYS_PER_CYCLE = Math.floor(ALL_CARDS.length / DAILY_NAMES);

/** A repeatable random source (mulberry32), so every player is dealt the same day's names. */
function seededRandom(seed: number): RandomSource {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 2 ** 32;
  };
}

/** A shuffled copy (Fisher–Yates). */
function shuffled<Item>(items: readonly Item[], random: RandomSource): Item[] {
  const result = [...items];
  for (let last = result.length - 1; last > 0; last--) {
    const swap = Math.floor(random() * (last + 1));
    [result[last], result[swap]] = [result[swap]!, result[last]!];
  }
  return result;
}

/** The puzzle number on a date, by the player's own calendar, so a new one starts at their midnight. */
export function puzzleNumber(date: Date): number {
  const day = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
  // A device whose clock is set before the first puzzle still gets one.
  return Math.max(1, Math.round((day - FIRST_DAY) / DAY_MS) + 1);
}

/** The ten names of a day's puzzle. */
export function dailyCards(puzzle: number): NameCard[] {
  const cycle = Math.floor((puzzle - 1) / DAYS_PER_CYCLE);
  const start = ((puzzle - 1) % DAYS_PER_CYCLE) * DAILY_NAMES;
  return shuffled(ALL_CARDS, seededRandom(cycle)).slice(start, start + DAILY_NAMES);
}

/** Every name in a random order for Sudden death, less today's ten, which it would give away. */
export function suddenDeathCards(puzzle: number, random: RandomSource = Math.random): NameCard[] {
  const todays = new Set(dailyCards(puzzle).map((card) => card.name));
  return shuffled(
    ALL_CARDS.filter((card) => !todays.has(card.name)),
    random,
  );
}

/** Seconds to answer the name after `answered` others. Sudden death speeds up as it goes. */
export function secondsAllowed(mode: GameMode, answered: number): number {
  if (mode === 'daily') return DAILY_SECONDS;
  return Math.max(SUDDEN_DEATH_FEWEST_SECONDS, SUDDEN_DEATH_SECONDS - Math.floor(answered / NAMES_PER_SECOND_LOST));
}

/** How many names were called right. */
export const scoreOf = (outcomes: readonly Outcome[]): number =>
  outcomes.filter((outcome) => outcome === 'right').length;

/** What a score out of ten makes you. */
export interface Rank {
  /** A real species, and never one the game asks about. */
  title: string;
  remark: string;
}

/** Ranks by the lowest score that earns them, best first. */
const RANKS: readonly (Rank & { from: number })[] = [
  { from: 10, title: 'Marvellous spatuletail', remark: 'Nothing gets past you. It must be exhausting.' },
  { from: 8, title: 'Shining sunbeam', remark: 'You could bluff your way through a museum.' },
  { from: 6, title: 'Handsome fruiteater', remark: 'Good looks, reasonable instincts.' },
  { from: 4, title: 'Strange weaver', remark: 'A coin would have done about as well.' },
  { from: 2, title: 'Sad flycatcher', remark: 'You believed in some truly terrible birds.' },
  { from: 0, title: 'Smooth-head blobfish', remark: 'Impressive, in its way. Guessing does better.' },
];

/** The rank for a day's score. */
export const rankFor = (score: number): Rank => RANKS.find((rank) => score >= rank.from)!;

const OUTCOME_MARKS: Record<Outcome, string> = { right: '✅', wrong: '❌', late: '⏰' };

/** The day's result to paste into a chat: the marks give nothing away to someone still to play. */
export function dailyShareText(puzzle: number, outcomes: readonly Outcome[], link: string): string {
  const score = scoreOf(outcomes);
  return [
    `Real or Ridiculous #${puzzle}: ${score}/${DAILY_NAMES}`,
    outcomes.map((outcome) => OUTCOME_MARKS[outcome]).join(''),
    `I am a ${rankFor(score).title.toLowerCase()}, which is a real animal.`,
    link,
  ].join('\n');
}

/** What ended a game of Sudden death, as the player would confess it. */
function confession(card: NameCard, outcome: Outcome): string {
  if (outcome === 'late') return `Then I froze at “${card.name}”.`;
  return card.isReal
    ? `Then I refused to believe in “${card.name}”, which is real.`
    : `Then I believed in “${card.name}”, which is not a thing.`;
}

/**
 * A game of Sudden death to paste into a chat.
 * @param last The name that ended it, and how; none when the player got through every name.
 */
export function suddenDeathShareText(
  score: number,
  last: { card: NameCard; outcome: Outcome } | null,
  link: string,
): string {
  const names = score === 1 ? 'name' : 'names';
  return [
    `Real or Ridiculous: I called ${score} ${names} right in a row.`,
    last ? confession(last.card, last.outcome) : 'Then it ran out of names.',
    link,
  ].join('\n');
}
