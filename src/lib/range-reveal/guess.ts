/** Range Reveal's guesses: what a guess is compared on, and how near it comes to the answer. */
import { getSpecies, monthCounts, MONTHS_IN_YEAR, occurrenceFacets, type NameHit, type NameUsage } from '~/lib/gbif';
import { LINEAGE_RANKS, type Puzzle } from './puzzles';

export const MAX_GUESSES = 6;

/** How near a guess came: its rank's place in `LINEAGE_RANKS`, or one of the two below. */
export const NOTHING_SHARED = -1;
export const CORRECT = LINEAGE_RANKS.length;

/** A turn taken, with all its row shows, so a saved game needs nothing looked up again. */
export interface Guess {
  /** Null for a turn given up for a hint. */
  key: number | null;
  name: string;
  scientificName: string;
  /** The closest rank shared with the answer: a place in `LINEAGE_RANKS`, NOTHING_SHARED or CORRECT. */
  closeness: number;
  /** The group shared at that rank. */
  sharedKey: number | null;
  sharedName: string | null;
  /** Mapped records. */
  records: number;
  /** The month with most records, 1 to 12; null with none dated. */
  month: number | null;
}

/** The turn a player gives up for the next hint. */
export const SKIPPED_TURN: Guess = {
  key: null,
  name: 'Skipped for a hint',
  scientificName: '',
  closeness: NOTHING_SHARED,
  sharedKey: null,
  sharedName: null,
  records: 0,
  month: null,
};

/** How far the game has got. */
export type GameStatus = 'playing' | 'won' | 'lost';

/** Whether a game is won, lost or still going. */
export function gameStatus(guesses: readonly Guess[]): GameStatus {
  if (guesses.at(-1)?.closeness === CORRECT) return 'won';
  return guesses.length >= MAX_GUESSES ? 'lost' : 'playing';
}

/** The closest group a species shares with the answer. */
function closestShared(usage: NameUsage, puzzle: Puzzle): Pick<Guess, 'closeness' | 'sharedKey' | 'sharedName'> {
  const closeness = LINEAGE_RANKS.findLastIndex((rank, place) => {
    const group = puzzle.lineage[place];
    return group ? group.key === usage[`${rank}Key`] : false;
  });
  const shared = puzzle.lineage[closeness];
  return { closeness, sharedKey: shared?.key ?? null, sharedName: shared?.name ?? null };
}

/** The answer itself as a guess: all known already, so a right answer never waits on GBIF. */
function rightGuess(puzzle: Puzzle): Guess {
  return {
    key: puzzle.key,
    name: puzzle.commonName,
    scientificName: puzzle.scientificName,
    closeness: CORRECT,
    sharedKey: null,
    sharedName: null,
    records: puzzle.records,
    month: puzzle.month,
  };
}

/**
 * Looks a guess up on GBIF and compares it with the answer.
 * @throws GbifRequestError or GbifUnavailableError when GBIF can't say; the turn should then not count.
 */
export async function judgeGuess(hit: NameHit, puzzle: Puzzle): Promise<Guess> {
  if (hit.key === puzzle.key) return rightGuess(puzzle);
  const [usage, { count, facets }] = await Promise.all([
    getSpecies(hit.key),
    occurrenceFacets({ taxonKey: hit.key, georeferenced: true }, ['month'], { facetLimit: MONTHS_IN_YEAR }),
  ]);
  // Another name for the answer.
  if (usage.speciesKey === puzzle.key) return rightGuess(puzzle);
  const months = monthCounts(facets['month'] ?? []);
  const busiest = Math.max(...months);
  return {
    key: hit.key,
    name: hit.commonName ?? hit.scientificName,
    scientificName: hit.scientificName,
    ...closestShared(usage, puzzle),
    records: count,
    month: busiest ? months.indexOf(busiest) + 1 : null,
  };
}

/** Which way the answer lies from a guess. */
export type Direction = 'up' | 'down' | 'same';

/** Counts within this share of each other read as about the same. */
const SAME_RECORDS_MARGIN = 0.1;

/** Whether the answer has more records than a guess, fewer, or about as many. */
export function recordsDirection(guess: Guess, puzzle: Puzzle): Direction {
  if (Math.abs(puzzle.records - guess.records) <= puzzle.records * SAME_RECORDS_MARGIN) return 'same';
  return puzzle.records > guess.records ? 'up' : 'down';
}

/** Whether the answer's busiest month is later in the calendar year than a guess's, earlier, or the same. */
export function monthDirection(month: number, puzzle: Puzzle): Direction {
  if (puzzle.month === month) return 'same';
  return puzzle.month > month ? 'up' : 'down';
}
