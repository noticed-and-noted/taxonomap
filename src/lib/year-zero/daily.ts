/**
 * Which species and years a day's Year Zero holds. Everyone gets the same day from the date alone, with no server:
 * the species are shuffled the same way for everybody, and dealt out until all have been played.
 */
import { DAY } from '~/lib/util/time';
import { PUZZLES, type SpreadPuzzle } from './puzzles';

export const ROUNDS_PER_DAY = 3;

/** One species stopped at a year, which the player guesses. */
export interface Round {
  puzzle: SpreadPuzzle;
  stopYear: number;
}

/** The day of game number 1, by the player's own calendar. */
const FIRST_DAY = Date.UTC(2026, 11, 24);
/** Keeps a deal's shuffle and a round's year from drawing the same random numbers. */
const YEAR_SEED = 1_000_003;

/**
 * The game's number on a date: 1 on the first day, one more each day after. A clock set before then gets game 1.
 * @param now The player's local time, so a new game starts at their midnight.
 */
export function gameNumber(now: Date): number {
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.max(1, Math.round((today - FIRST_DAY) / DAY) + 1);
}

/** Repeatable random numbers from 0 to 1 (mulberry32), the same in every browser for a seed. */
function randomFrom(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 2 ** 32;
  };
}

/** The items in an order set by the seed (Fisher–Yates). */
function shuffled<Item>(items: readonly Item[], seed: number): Item[] {
  const random = randomFrom(seed);
  const order = [...items];
  for (let last = order.length - 1; last > 0; last--) {
    const pick = Math.floor(random() * (last + 1));
    [order[last], order[pick]] = [order[pick]!, order[last]!];
  }
  return order;
}

/** A day's rounds: three species, each stopped at a year when it was still spreading. */
export function roundsFor(game: number): Round[] {
  const gamesPerDeal = Math.floor(PUZZLES.length / ROUNDS_PER_DAY);
  const deal = Math.floor((game - 1) / gamesPerDeal);
  const start = ((game - 1) % gamesPerDeal) * ROUNDS_PER_DAY;
  const random = randomFrom(game * YEAR_SEED);
  return shuffled(PUZZLES, deal + 1)
    .slice(start, start + ROUNDS_PER_DAY)
    .map((puzzle) => {
      const [first, last] = puzzle.stops;
      return { puzzle, stopYear: first + Math.floor(random() * (last - first + 1)) };
    });
}
