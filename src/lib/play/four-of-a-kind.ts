/**
 * Four of a Kind: 16 species to sort into four hidden groups of four. The rules, with no page or storage: which board a
 * day gets, what a guess earns, where a game stands after its guesses, and the result to paste.
 */
import boardsJson from '~/data/four-of-a-kind/boards.json';

/** One of a board's 16 species. */
export interface Tile {
  /** GBIF's key for the species. */
  key: number;
  /** What the tile says, which may be only part of the name ("Fox"). Unique on its board. */
  label: string;
  /** The species' full name, where the label is only part of it ("Fox Moth"). */
  name?: string;
}

/** Four species and what they share. */
export interface Group {
  title: string;
  /** Explains the link once the group is found, where the title leaves room for doubt. */
  note?: string;
  tiles: readonly Tile[];
  /** Labels from the board's other groups that fit this title too: its red herrings. */
  alsoFits?: readonly string[];
}

/** Four groups. */
export type Board = readonly Group[];

/** Every board, in the order the days take them. */
export const BOARDS: readonly Board[] = boardsJson;

export const GROUP_SIZE = 4;
export const MAX_MISTAKES = 4;

/** The day of board 1, in the viewer's own calendar (year, month from 0, day). */
const FIRST_DAY = Date.UTC(2026, 11, 24);
const DAY_MS = 86_400_000;

/** The number of a day's board, counting from 1; earlier days get board 1. */
export function boardNumberOn(date: Date): number {
  const day = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
  return Math.max(1, Math.round((day - FIRST_DAY) / DAY_MS) + 1);
}

/** The board with a number; past the last one, they start again. */
export function boardAt(boardNumber: number): Board {
  return BOARDS[(boardNumber - 1) % BOARDS.length]!;
}

/** A tile's species, in full. */
export const fullName = (tile: Tile): string => tile.name ?? tile.label;

/** Every label on a board. */
export const labelsOf = (board: Board): string[] => board.flatMap((group) => group.tiles.map((tile) => tile.label));

/** Which of a board's groups a label belongs to. */
function groupIndexOf(board: Board, label: string): number {
  return board.findIndex((group) => group.tiles.some((tile) => tile.label === label));
}

/** How a guess did: all four of a group, three of one, or neither. */
export type Verdict = 'right' | 'close' | 'wrong';

/** Judges four labels. */
export function judge(board: Board, guess: readonly string[]): Verdict {
  const found = board.map((group) => group.tiles.filter((tile) => guess.includes(tile.label)).length);
  const most = Math.max(...found);
  if (most === GROUP_SIZE) return 'right';
  return most === GROUP_SIZE - 1 ? 'close' : 'wrong';
}

/** Where a game stands. */
export interface Standing {
  /** The groups found, by their place on the board, in the order they were found. */
  found: number[];
  mistakes: number;
  status: 'playing' | 'won' | 'lost';
}

/** Where a game stands after its guesses. */
export function standingAfter(board: Board, guesses: readonly (readonly string[])[]): Standing {
  const rightGuesses = guesses.filter((guess) => judge(board, guess) === 'right');
  const found = rightGuesses.map((guess) => groupIndexOf(board, guess[0]!));
  const mistakes = guesses.length - found.length;
  if (found.length === board.length) return { found, mistakes, status: 'won' };
  return { found, mistakes, status: mistakes >= MAX_MISTAKES ? 'lost' : 'playing' };
}

/** Whether two guesses are the same four labels, in any order. */
export function isSameGuess(left: readonly string[], right: readonly string[]): boolean {
  return left.length === right.length && left.every((label) => right.includes(label));
}

/** Numbers from 0 up to 1 that are the same for everyone with the same seed (mulberry32). */
export function seededRandom(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4_294_967_296;
  };
}

/** The items in a new order. */
export function shuffled<Item>(items: readonly Item[], random: () => number = Math.random): Item[] {
  const result = [...items];
  for (let last = result.length - 1; last > 0; last--) {
    const pick = Math.floor(random() * (last + 1));
    [result[last], result[pick]] = [result[pick]!, result[last]!];
  }
  return result;
}

/** Marks each group in the result to paste and beside the groups found: four shapes, so colour isn't needed. */
export const GROUP_MARKS = ['🌿', '🐾', '🐚', '🍄'] as const;

/** The result to paste: a row of marks per guess, which gives none of the answers away. */
export function resultText(board: Board, boardNumber: number, guesses: readonly (readonly string[])[]): string {
  const rows = guesses.map((guess) => guess.map((label) => GROUP_MARKS[groupIndexOf(board, label)]).join(''));
  return [`Taxonomap Four of a Kind #${boardNumber}`, ...rows].join('\n');
}

/**
 * How many ways a board's labels can fill its groups, four to each, counting what fits by `alsoFits` as well as the
 * answers. A fair board has exactly 1.
 */
export function countSolutions(board: Board): number {
  const labels = labelsOf(board);
  const fitting = board.map((group) => new Set([...group.tiles.map((tile) => tile.label), ...(group.alsoFits ?? [])]));
  const room = board.map(() => GROUP_SIZE);

  const countFrom = (position: number): number => {
    const label = labels[position];
    if (label === undefined) return 1;
    let total = 0;
    fitting.forEach((fits, groupIndex) => {
      if (!fits.has(label) || room[groupIndex] === 0) return;
      room[groupIndex]!--;
      total += countFrom(position + 1);
      room[groupIndex]!++;
    });
    return total;
  };

  return countFrom(0);
}
