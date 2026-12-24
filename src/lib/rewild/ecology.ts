/**
 * One year in the valley. Every species has a number from 0 (gone) to 1 (as common as the valley could ever hold).
 * Each year it moves towards the room that its food, helpers and the land leave it, then loses what was eaten.
 *
 * Only +, −, ×, ÷, min and max are used, which every browser rounds alike, so a shared valley replays exactly.
 */
import { isPlant, KIND_RULES } from './kinds';
import { LAND, type Land, type Species } from './types';

/** What is holding a species back, or how it is doing if nothing is. */
export type Standing = 'thriving' | 'growing' | 'steady' | 'hungry' | 'eaten' | 'soil' | 'water' | 'shade' | 'gone';

/** The valley at the end of a year. */
export interface Year {
  numbers: readonly number[];
  land: Land;
}

/** Fewer than this can't find each other to breed. */
export const TOO_FEW = 0.05;
/** Numbers from which a species counts as common. */
export const COMMON = 0.6;
/** The share of the way to its new level that each part of the land moves in a year. */
const LAND_PACE: Land = { soil: 0.2, water: 0.4, shade: 1 };
/** Below this share of what a species needs, the land gives it no room at all. */
const LEAST_FIT = 0.4;
const ROOM_WITHOUT_HELP = 0.5;
/** Half a population of helpers does the whole job. */
const ENOUGH_HELP = 0.5;
/** How much of the open-ground plants a closed canopy shades out. */
const SHADED_OUT = 0.5;
/** Scales every bite, so the whole food web can be made harsher or gentler at once. */
const APPETITE = 1.4;
const DECLINE = 0.55;
/** Prey this scarce are half as likely to be found. */
const HIDING = 0.06;
/** Fed or suited less than this, a species is held back by it. */
const HELD_BACK = 0.7;
const STANDSTILL = 0.01;

const clamp = (value: number) => Math.max(0, Math.min(1, value));

/** What a species needs of the land, its kind's soil included. */
export const needsOf = ({ kind, needs }: Species): Land => ({
  soil: needs.soil ?? KIND_RULES[kind].soil,
  water: needs.water ?? 0,
  shade: needs.shade ?? 0,
});

/** How well the land suits a species, by what limits it most: 0 not at all, 1 fully. */
export function fitOf(species: Species, land: Land): { fit: number; limit: keyof Land } {
  const needs = needsOf(species);
  const fits = LAND.map((part) => ({
    limit: part,
    fit: needs[part] === 0 ? 1 : clamp((land[part] / needs[part] - LEAST_FIT) / (1 - LEAST_FIT)),
  }));
  return fits.reduce((worst, next) => (next.fit < worst.fit ? next : worst));
}

const sumOf = (places: readonly number[], numbers: readonly number[]) =>
  places.reduce((sum, place) => sum + numbers[place]!, 0);

/** How well fed an animal is, from 0 to 1. */
export function fedOf({ kind, eats }: Species, numbers: readonly number[]): number {
  // An animal with one kind of food needs less of it than the rules ask of one with several.
  const hunger = Math.min(KIND_RULES[kind].hunger, eats.length * 0.6);
  return clamp(sumOf(eats, numbers) / hunger);
}

/** How much of the work of its pollinators and seed-carriers gets done for each plant; 1 for those with none. */
function helpFor(cast: readonly Species[], numbers: readonly number[]): number[] {
  return cast.map((_species, place) => {
    const helpers = cast.flatMap(({ helps }, helper) => (helps.includes(place) ? [helper] : []));
    if (!helpers.length) return 1;
    return ROOM_WITHOUT_HELP + (1 - ROOM_WITHOUT_HELP) * clamp(sumOf(helpers, numbers) / ENOUGH_HELP);
  });
}

/** How much of each species is eaten in a year. */
function eatenFrom(cast: readonly Species[], numbers: readonly number[]): number[] {
  const eaten = cast.map(() => 0);
  cast.forEach(({ kind, eats, bite = KIND_RULES[kind].bite }, eater) => {
    const food = sumOf(eats, numbers);
    if (food === 0) return;
    for (const place of eats) {
      const share = numbers[place]! / food;
      eaten[place]! += APPETITE * bite * numbers[eater]! * share * (numbers[place]! / (numbers[place]! + HIDING));
    }
  });
  return eaten;
}

/** The land a year on: what the valley's life adds to it, reached a little at a time. */
function nextLand(cast: readonly Species[], numbers: readonly number[], land: Land, bare: Land): Land {
  const next = { ...land };
  for (const part of LAND) {
    const given = cast.reduce((sum, { kind, gives }, place) => {
      const usual = part === 'water' ? 0 : KIND_RULES[kind].gives[part];
      return sum + (gives[part] ?? usual) * numbers[place]!;
    }, 0);
    next[part] = land[part] + (clamp(bare[part] + given) - land[part]) * LAND_PACE[part];
  }
  return next;
}

function grow(number: number, room: number, growth: number): number {
  return number < room ? number + growth * number * (1 - number / room) : number - (number - room) * DECLINE;
}

/**
 * The valley a year on.
 * @param bare The land as it is with nothing living there.
 */
export function nextYear(cast: readonly Species[], { numbers, land }: Year, bare: Land): Year {
  const eaten = eatenFrom(cast, numbers);
  const help = helpFor(cast, numbers);
  const next = cast.map((species, place) => {
    const isOpenGround = species.kind === 'grass' || species.kind === 'flower';
    const light = isOpenGround ? 1 - SHADED_OUT * land.shade : 1;
    const plenty = isPlant(species.kind) ? help[place]! * light : fedOf(species, numbers);
    const room = fitOf(species, land).fit * plenty;
    const grown = clamp(grow(numbers[place]!, room, KIND_RULES[species.kind].growth) - eaten[place]!);
    return grown < TOO_FEW ? 0 : grown;
  });
  return { numbers: next, land: nextLand(cast, next, land, bare) };
}

/** How each species is doing, and what is holding it back. */
export function standings(cast: readonly Species[], before: Year, now: Year): Standing[] {
  const eaten = eatenFrom(cast, now.numbers);
  return cast.map((species, place) => {
    const number = now.numbers[place]!;
    if (number === 0) return 'gone';
    const change = number - before.numbers[place]!;
    const { fit, limit } = fitOf(species, now.land);
    if (number >= COMMON && change > -STANDSTILL) return 'thriving';
    if (fit < HELD_BACK) return limit;
    if (!isPlant(species.kind) && fedOf(species, now.numbers) < HELD_BACK) return 'hungry';
    if (change > STANDSTILL) return 'growing';
    return eaten[place]! > number * KIND_RULES[species.kind].growth * 0.3 ? 'eaten' : 'steady';
  });
}
