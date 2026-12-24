/**
 * Range Reveal's puzzles: one species a day, the same for everyone, from a list made ahead of time
 * (src/data/range-reveal). After the last one the list starts again.
 */
import puzzleRows from '~/data/range-reveal/puzzles.json';
import { DAY } from '~/lib/util/time';

/** A country, and its share of a species' mapped records (0 to 1). */
export type CountryShare = [code: string, share: number];

/** One group a species belongs to; null where GBIF's backbone leaves the rank out (reptiles have no order). */
export type LineageGroup = { key: number; name: string } | null;

/** A day's species, with what its clues are drawn from. */
export interface Puzzle {
  key: number;
  commonName: string;
  scientificName: string;
  /** Kingdom to genus, as `LINEAGE_RANKS`. */
  lineage: LineageGroup[];
  /** Records with usable coordinates, as the map shows. */
  records: number;
  /** The month with most records, 1 to 12, and its share of the records that have one. */
  month: number;
  monthShare: number;
  /** The countries with most records, most first. */
  countries: CountryShare[];
}

/** The ranks a guess is compared at, broadest first. */
export const LINEAGE_RANKS = ['kingdom', 'phylum', 'class', 'order', 'family', 'genus'] as const;

/** Every puzzle, in the order they are played. */
export const PUZZLES = puzzleRows as unknown as readonly Puzzle[];

/** The day of puzzle 1. Set it to the launch day (or a few weeks before, to launch with some earlier ones to play). */
const FIRST_DAY = Date.UTC(2026, 11, 1);

/** The number of the puzzle for a date where the player is: each player's own midnight brings the next. */
export function puzzleNumberOn(date: Date): number {
  // Counted between UTC midnights, so a day the clocks change is still one day.
  const day = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
  return Math.max(1, Math.round((day - FIRST_DAY) / DAY) + 1);
}

/** The puzzle with a number, from 1. */
export function puzzleAt(puzzleNumber: number): Puzzle {
  return PUZZLES[(puzzleNumber - 1) % PUZZLES.length]!;
}

/** The day a puzzle is for, such as "24 December". */
export function puzzleDate(puzzleNumber: number): string {
  const day = new Date(FIRST_DAY + (puzzleNumber - 1) * DAY);
  return day.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' });
}
