/**
 * A finished game as a link, for a friend to beat. It all sits after the # of the address, which browsers don't send
 * to the server. Anyone can edit a link, so everything read from one is checked.
 */
import { LAST_TURN } from './calendar';
import { INVADERS } from './invaders';
import { boast, peakShare } from './score';
import type { Game, InvaderId, Table, World } from './types';

/** Bump when the board or the shape of a link changes: older links then read as unknown rather than wrongly. */
const VERSION = 1;
const HASH_KEY = 'beat=';
export const MAX_NAME_LENGTH = 16;
const MAX_BOAST_LENGTH = 80;
const SHARE_SCALE = 1000;
const BITS = 8;

/** Somebody else's finished game. */
export interface Rival {
  invader: InvaderId;
  start: string;
  seed: number;
  name: string;
  /** What it did, in words. */
  boast: string;
  /** The most of the world it held. */
  share: number;
  turn: number;
  /** Places it ever reached. */
  reached: ReadonlySet<number>;
}

type Packed = [
  ...[version: number, invader: string, start: string, seed: number],
  ...[name: string, boast: string, share: number, turn: number],
];

const tidy = (text: string, longest: number): string =>
  text
    .replace(/[\p{C}<>]/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, longest)
    .trim();

/** Trims a name to something short with no control characters. */
export const tidyName = (name: string): string => tidy(name, MAX_NAME_LENGTH);

const toBase64Url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replace(/=+$/, '');

const fromBase64Url = (packed: string) =>
  Uint8Array.from(atob(packed.replaceAll('-', '+').replaceAll('_', '/')), (character) => character.charCodeAt(0));

/** One bit for each place, set if it was reached. */
function packPlaces(since: readonly number[]): Uint8Array {
  const bytes = new Uint8Array(Math.ceil(since.length / BITS));
  since.forEach((turn, index) => {
    if (turn >= 0) bytes[Math.floor(index / BITS)]! |= 1 << (index % BITS);
  });
  return bytes;
}

const unpackPlaces = (bytes: Uint8Array, count: number): Set<number> =>
  new Set(
    Array.from({ length: count }, (_item, index) => index).filter(
      (index) => (bytes[Math.floor(index / BITS)]! >> (index % BITS)) & 1,
    ),
  );

/** The part of the address, after the #, that holds a finished game. */
export function challengeHash(game: Game, table: Table): string {
  const share = Math.round(peakShare(game) * SHARE_SCALE);
  const packed: Packed = [
    ...([VERSION, game.invader, game.start, game.seed] as const),
    ...([game.name, boast(game, table), share, game.turn] as const),
  ];
  const words = toBase64Url(new TextEncoder().encode(JSON.stringify(packed)));
  return `${HASH_KEY}${words}.${toBase64Url(packPlaces(game.since))}`;
}

const isCount = (value: unknown, most: number): value is number =>
  Number.isInteger(value) && (value as number) >= 0 && (value as number) <= most;

/** Checks what a link held. */
function readPacked(packed: unknown, reached: ReadonlySet<number>): Rival | null {
  if (!Array.isArray(packed) || packed[0] !== VERSION) return null;
  const [, id, start, seed, name, words, share, turn] = packed as unknown[];
  const invader = INVADERS.find((known) => known.id === id);
  if (!invader || !invader.starts.includes(start as string)) return null;
  if (typeof name !== 'string' || typeof words !== 'string') return null;
  if (!isCount(seed, 2 ** 32) || !isCount(share, SHARE_SCALE) || !isCount(turn, LAST_TURN)) return null;
  return {
    ...{ invader: invader.id, start: start as string, seed, turn, reached },
    name: tidyName(name) || 'Somebody',
    boast: tidy(words, MAX_BOAST_LENGTH),
    share: share / SHARE_SCALE,
  };
}

/** The game a link carries, or null if there is none that can be read. */
export function readChallenge(hash: string, world: World): Rival | null {
  const packed = hash.replace(/^#/, '');
  if (!packed.startsWith(HASH_KEY)) return null;
  try {
    const [words, places] = packed.slice(HASH_KEY.length).split('.').map(fromBase64Url) as [Uint8Array, Uint8Array];
    const reached = unpackPlaces(places, world.places.length);
    return readPacked(JSON.parse(new TextDecoder().decode(words)), reached);
  } catch {
    // Cut short or altered on the way: play without it.
    return null;
  }
}
