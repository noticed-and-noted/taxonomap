/**
 * A finished run as a link, for a friend to race. It all sits after the # of the address, which browsers don't send to
 * the server. Anyone can edit a link, so everything read from one is checked, and nothing in it is trusted as a score.
 */
import { grid } from './grid';
import { JOURNEYS } from './journeys';
import type { Ending, Game, JourneyId } from './types';

/** Bump when the board, the rules or the shape of a link changes: older links then read as unknown rather than wrongly. */
const VERSION = 2;
const HASH_KEY = 'race=';
export const MAX_NAME_LENGTH = 16;
const MAX_TURNS = 200;
const MAX_CAUSE_LENGTH = 40;
const RADIX = 36;
const ENDINGS = ['arrived', 'late', 'starved', 'hunted', 'lost'] as const;

/** Somebody else's run, to race against. */
export interface Ghost {
  journey: JourneyId;
  seed: number;
  name: string;
  ending: Ending;
  days: number;
  score: number;
  /** The cell at the end of each turn. */
  path: number[];
}

type Packed = [
  version: number,
  journey: string,
  seed: number,
  name: string,
  ending: number,
  cause: string,
  days: number,
  score: number,
  path: string,
];

/** Trims a name to something short with no control characters. */
export const tidyName = (name: string): string =>
  name
    .replace(/[\p{C}<>]/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_NAME_LENGTH);

const causeOf = (ending: Ending): string => {
  if (ending.kind === 'hunted') return ending.by;
  return ending.kind === 'lost' ? ending.to : '';
};

const toBase64Url = (text: string) =>
  btoa(String.fromCharCode(...new TextEncoder().encode(text)))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replace(/=+$/, '');

const fromBase64Url = (packed: string) =>
  new TextDecoder().decode(
    Uint8Array.from(atob(packed.replaceAll('-', '+').replaceAll('_', '/')), (character) => character.charCodeAt(0)),
  );

/** The part of the address, after the #, that holds a finished run. */
export function raceHash(game: Game, score: number): string {
  const packed: Packed = [
    VERSION,
    game.journey,
    game.seed,
    game.name,
    ENDINGS.indexOf(game.ending!.kind),
    causeOf(game.ending!),
    game.day,
    score,
    game.path.map((cell) => cell.toString(RADIX)).join('.'),
  ];
  return HASH_KEY + toBase64Url(JSON.stringify(packed));
}

const isCount = (value: unknown, most: number): value is number =>
  Number.isInteger(value) && (value as number) >= 0 && (value as number) <= most;

function readEnding(kind: unknown, cause: unknown): Ending | null {
  const name = isCount(kind, ENDINGS.length - 1) ? ENDINGS[kind]! : null;
  if (!name || typeof cause !== 'string') return null;
  const blame = cause.replace(/[^\p{L}\p{N} '’-]/gu, '').slice(0, MAX_CAUSE_LENGTH);
  if (name === 'hunted') return { kind: name, by: blame || 'something' };
  return name === 'lost' ? { kind: name, to: blame || 'the weather' } : { kind: name };
}

function readPath(packed: unknown): number[] | null {
  if (typeof packed !== 'string') return null;
  const path = packed.split('.').map((cell) => parseInt(cell, RADIX));
  return path.length <= MAX_TURNS && path.every((cell) => isCount(cell, grid().length - 1)) ? path : null;
}

/** Checks what a link held. */
function readPacked(packed: unknown): Ghost | null {
  if (!Array.isArray(packed) || packed[0] !== VERSION) return null;
  const [, id, seed, name, kind, cause, days, score, cells] = packed as unknown[];
  const journey = JOURNEYS.find((known) => known.id === id)?.id;
  const [ending, path] = [readEnding(kind, cause), readPath(cells)];
  if (!journey || !ending || !path || typeof name !== 'string') return null;
  if (!isCount(seed, 2 ** 32) || !isCount(days, 2000) || !isCount(score, 20_000)) return null;
  return { journey, seed, name: tidyName(name) || 'Somebody', ending, days, score, path };
}

/** The run a link carries, or null if there is none that can be read. */
export function readRace(hash: string): Ghost | null {
  const packed = hash.replace(/^#/, '');
  if (!packed.startsWith(HASH_KEY)) return null;
  try {
    return readPacked(JSON.parse(fromBase64Url(packed.slice(HASH_KEY.length))));
  } catch {
    // Cut short or altered on the way: play without it.
    return null;
  }
}
