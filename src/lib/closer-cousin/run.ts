/** A run of Closer Cousin: every question in an order drawn from a seed, so a friend can be sent the very same run. */
import { QUESTIONS, type CousinQuestion, type Difficulty } from './questions';
import type { SpeciesId } from './species';

/** A question as asked: its two choices in the order they are shown. */
export interface CousinRound extends CousinQuestion {
  choices: readonly [SpeciesId, SpeciesId];
}

/** Someone else's run to match: the same questions, and the streak to beat. */
export interface Challenge {
  seed: number;
  streakToBeat: number;
}

/** The page's address, which a challenge link adds its run to. */
export const GAME_PATH = '/closer-cousin/';

const SEED_LIMIT = 2 ** 31;
/** Seeds are written in base 36, to keep links short. */
const SEED_RADIX = 36;
const DIFFICULTIES: readonly Difficulty[] = ['warm-up', 'tricky', 'brutal'];

/** A seed for a new run. */
export const newSeed = (): number => Math.floor(Math.random() * SEED_LIMIT);

/**
 * Mulberry32, a small seeded generator: Math.random can't be given a seed.
 * @returns A function giving the next number, from 0 up to 1.
 */
function seededRandom(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), state | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 2 ** 32;
  };
}

/** A shuffled copy (Fisher–Yates). */
function shuffled<Item>(items: readonly Item[], random: () => number): Item[] {
  const result = [...items];
  for (let last = result.length - 1; last > 0; last--) {
    const pick = Math.floor(random() * (last + 1));
    [result[last], result[pick]] = [result[pick]!, result[last]!];
  }
  return result;
}

/** Every question for a seed, warm-ups first and brutal ones last. */
export function roundsFor(seed: number): CousinRound[] {
  const random = seededRandom(seed);
  return DIFFICULTIES.flatMap((difficulty) =>
    shuffled(
      QUESTIONS.filter((question) => question.difficulty === difficulty),
      random,
    ),
  ).map((question) => {
    const { closer, farther } = question;
    return { ...question, choices: random() < 0.5 ? [closer, farther] : [farther, closer] };
  });
}

/** The challenge a link carries; null for a plain link or one that has been garbled. */
export function readChallenge(search: string): Challenge | null {
  const params = new URLSearchParams(search);
  const run = params.get('run') ?? '';
  const beat = params.get('beat') ?? '';
  if (!/^[0-9a-z]{1,6}$/.test(run) || !/^\d{1,3}$/.test(beat)) return null;

  const seed = parseInt(run, SEED_RADIX);
  const streakToBeat = Number(beat);
  return seed < SEED_LIMIT && streakToBeat <= QUESTIONS.length ? { seed, streakToBeat } : null;
}

/** A link to the same run, with the streak to beat. */
export function challengeUrl(origin: string, { seed, streakToBeat }: Challenge): string {
  return `${origin}${GAME_PATH}?run=${seed.toString(SEED_RADIX)}&beat=${streakToBeat}`;
}
