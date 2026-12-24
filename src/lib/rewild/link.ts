/**
 * A finished valley as a link, for a friend to visit. It sits after the # of the address, which browsers don't send to
 * the server, and holds only the seed, the moves and a name: the visitor's browser replays them, so a link can't claim
 * a valley that wasn't grown, and anything altered simply doesn't open.
 */
import { VALLEY_IDS, type ValleyId } from './types';

/** Bump when a rule or a cast changes: older links would replay into a different valley. */
export const RULES_VERSION = 1;
const HASH_KEY = 'valley=';
const SEPARATOR = '~';
const RADIX = 36;
const MOST_SEEDS = 2 ** 32;
export const MAX_NAME_LENGTH = 20;

/** A run as it is saved and shared. */
export interface SavedRun {
  valley: ValleyId;
  seed: number;
  name: string;
  moves: string;
}

/** Trims a name to something short with no control characters. */
export const tidyName = (name: string): string =>
  name
    .replace(/[\p{C}<>~]/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_NAME_LENGTH);

/** The part of the address, after the #, that holds a finished valley. */
export const visitHash = ({ valley, seed, moves, name }: SavedRun): string =>
  HASH_KEY + [RULES_VERSION, valley, seed.toString(RADIX), moves, encodeURIComponent(name)].join(SEPARATOR);

/** The run a link carries, or null if there is none that can be read. Its moves are checked by replaying them. */
export function readVisit(hash: string): SavedRun | null {
  const packed = hash.replace(/^#/, '');
  if (!packed.startsWith(HASH_KEY)) return null;
  const [version, id, seedText = '', moves = '', name = ''] = packed.slice(HASH_KEY.length).split(SEPARATOR);
  const valley = VALLEY_IDS.find((known) => known === id);
  const seed = parseInt(seedText, RADIX);
  if (version !== `${RULES_VERSION}` || !valley || !(seed >= 0 && seed < MOST_SEEDS)) return null;
  try {
    return { valley, seed, moves, name: tidyName(decodeURIComponent(name)) || 'Somebody' };
  } catch {
    // A name cut short in the middle of a letter: the link was damaged on the way.
    return null;
  }
}
