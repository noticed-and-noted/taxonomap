/**
 * Packs: the five noises of a game. A pack is named by a short code, so everybody with the same code hears the same
 * noises and sees the same answers. The day's pack is named by its date.
 */
import noises from '~/data/noises/noises.json';
import { isoDate } from '~/lib/dates';
import { DAY } from '~/lib/util/time';
import type { Noise } from './types';

/** Every noise in the game. */
export const NOISES = noises as Noise[];

/** Noises in a game. */
export const ROUNDS = 5;

/** Days before a daily noise can come round again. */
const DAYS_PER_CYCLE = Math.floor(NOISES.length / ROUNDS);

const PACK_CODE = /^[a-z0-9-]{1,16}$/;
const DAILY_CODE = /^\d{4}-\d{2}-\d{2}$/;
const RANDOM_CODE_LENGTH = 6;
const BASE_36 = 36;

const FNV_OFFSET = 0x811c9dc5;
const FNV_PRIME = 0x01000193;
const UINT32_RANGE = 2 ** 32;

/** A number from 0 up to 1 that depends only on the text (FNV-1a, with its bits mixed so that similar texts differ). */
function fractionOf(text: string): number {
  let hash = FNV_OFFSET;
  for (const character of text) hash = Math.imul(hash ^ character.codePointAt(0)!, FNV_PRIME);
  hash = Math.imul(hash ^ (hash >>> 15), 0x85ebca6b);
  hash = Math.imul(hash ^ (hash >>> 13), 0xc2b2ae35);
  return ((hash ^ (hash >>> 16)) >>> 0) / UINT32_RANGE;
}

/** The items in an order that depends only on the seed. */
function shuffled<Item>(items: readonly Item[], seed: string): Item[] {
  return items
    .map((item, index) => ({ item, position: fractionOf(`${seed}/${index}`) }))
    .sort((left, right) => left.position - right.position)
    .map(({ item }) => item);
}

/** The code of the pack for the viewer's own day. */
export const dailyPack = (now = new Date()): string => isoDate(now);

/** Whether a code names a day's pack. */
export const isDailyPack = (code: string): boolean => DAILY_CODE.test(code) && !Number.isNaN(Date.parse(code));

/** A new pack's code. */
export function randomPack(random = Math.random): string {
  return Math.floor(random() * BASE_36 ** RANDOM_CODE_LENGTH)
    .toString(BASE_36)
    .padStart(RANDOM_CODE_LENGTH, '0');
}

/** A pack code from a link, or null when it isn't one. */
export function parsePack(code: string | null): string | null {
  return code && PACK_CODE.test(code) ? code : null;
}

/** The pack's noises, in order. Consecutive days share none until every noise has had its turn. */
export function packNoises(code: string): Noise[] {
  if (!isDailyPack(code)) return shuffled(NOISES, code).slice(0, ROUNDS);
  const day = Date.parse(code) / DAY;
  const cycle = Math.floor(day / DAYS_PER_CYCLE);
  const start = (day - cycle * DAYS_PER_CYCLE) * ROUNDS;
  return shuffled(NOISES, `cycle-${cycle}`).slice(start, start + ROUNDS);
}

/** The answers offered for a noise, the right one among them. */
export function answersFor(noise: Noise, code: string): string[] {
  return shuffled([noise.name, ...noise.decoys, noise.absurdDecoy], `${code}/${noise.slug}`);
}
