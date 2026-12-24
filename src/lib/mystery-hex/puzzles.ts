/** Mystery Hex's daily puzzles: what one holds, and which one a day has. */
import { DAY } from '~/lib/util/time';
import type { Place } from './geo';

/** An animal recorded in the hexagon. */
export interface Clue {
  /** GBIF species key. */
  key: number;
  name: string;
  /** Its records in the hexagon since 1990. */
  records: number;
  /** The part of its records worldwide since 1990 that are in the hexagon, 0 to 1. */
  share: number;
}

/** A hexagon to find. */
export interface Puzzle {
  name: string;
  region: string;
  centre: Place;
  /** Its outline, the first corner repeated at the end. */
  ring: [number, number][];
  /** From a widespread animal to the one that most gives the place away. */
  clues: Clue[];
}

/** The grid level the hexagons are from, on which Explore opens them. */
export const PUZZLE_LEVEL = 4;
/** The day of puzzle number 1. */
const FIRST_DAY = Date.UTC(2026, 11, 24);

/** The number of the viewer's day, by their own clock: 1 on the first day, and never less. */
export function puzzleNumber(now: Date): number {
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.max(1, Math.round((today - FIRST_DAY) / DAY) + 1);
}

/** The puzzle with a number; they come round again once all have been used. */
export async function loadPuzzle(number: number): Promise<Puzzle> {
  const { default: puzzles } = await import('~/data/mystery-hex/puzzles.json');
  return (puzzles as unknown as Puzzle[])[(number - 1) % puzzles.length]!;
}

/** The hexagon in Explore, with its panel of species open. */
export function exploreHexPath({ centre: [lng, lat] }: Puzzle): string {
  return `/?panel=hex&hex=${lng.toFixed(4)},${lat.toFixed(4)},${PUZZLE_LEVEL}&view=${lng.toFixed(2)},${lat.toFixed(2)},4.5`;
}
