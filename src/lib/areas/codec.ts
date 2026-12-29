/**
 * What is drawn in the page's address (`?ag=`), so a view can be shared. Each area or line is its kind, its numbers and
 * its name: `p_{corners}_{name}`, `c_{centre and radius}_{name}` or `l_{places}_{name}`, joined by `*`. Corners are whole ten-thousandths of a degree,
 * each written as its distance from the last in base 36, which keeps a detailed outline short.
 */
import { round, type LngLat } from '~/lib/gbif/params';
import {
  CORNER_DECIMALS,
  MAX_AREAS,
  MAX_CORNERS,
  MAX_LINES,
  MAX_NAME_LENGTH,
  RADIUS_DECIMALS,
  shapeProblem,
  isArea,
  type DrawnShape,
  type MapItem,
} from './model';

const AREA_SEPARATOR = '*';
const FIELD_SEPARATOR = '_';
const NUMBER_SEPARATOR = '.';
const BASE = 36;
const CORNER_SCALE = 10 ** CORNER_DECIMALS;
const RADIUS_SCALE = 10 ** RADIUS_DECIMALS;
/** A base 36 whole number, no longer than any the encoder writes. */
const NUMBER_PATTERN = /^-?[0-9a-z]{1,6}$/;
/** A place's longitude and latitude, or a circle's radius after them. */
const NUMBERS_PER_PLACE = 2;
const NUMBERS_PER_CIRCLE = 3;

/** A name as an area keeps it: one line, trimmed, short, and without the character that parts areas in the address. */
export function tidyName(name: string): string {
  return name.replaceAll(AREA_SEPARATOR, '').replace(/\s+/g, ' ').trim().slice(0, MAX_NAME_LENGTH).trim();
}

/** Places as whole numbers, each from the one before. */
function placeSteps(places: readonly LngLat[]): number[] {
  const scaled = places.map(([lng, lat]) => [Math.round(lng * CORNER_SCALE), Math.round(lat * CORNER_SCALE)] as const);
  return scaled.flatMap(([lng, lat], index) => {
    const [lastLng, lastLat] = scaled[index - 1] ?? [0, 0];
    return [lng - lastLng, lat - lastLat];
  });
}

/** The places some steps lead through. */
function placesFrom(steps: readonly number[]): LngLat[] {
  const places: LngLat[] = [];
  let [lng, lat] = [0, 0];
  for (let index = 0; index < steps.length; index += NUMBERS_PER_PLACE) {
    lng += steps[index]!;
    lat += steps[index + 1]!;
    places.push([round(lng / CORNER_SCALE, CORNER_DECIMALS), round(lat / CORNER_SCALE, CORNER_DECIMALS)]);
  }
  return places;
}

/** The letter each kind goes by. */
const KIND_LETTERS = { polygon: 'p', circle: 'c', line: 'l' } as const satisfies Record<DrawnShape['kind'], string>;

/** A shape's kind and numbers. */
function encodeShape(shape: DrawnShape): string {
  const numbers =
    shape.kind === 'circle'
      ? [...placeSteps([shape.centre]), Math.round(shape.radiusKm * RADIUS_SCALE)]
      : placeSteps(shape.corners);
  const text = numbers.map((value) => value.toString(BASE)).join(NUMBER_SEPARATOR);
  return `${KIND_LETTERS[shape.kind]}${FIELD_SEPARATOR}${text}`;
}

/** What is drawn as the page's address holds it. */
export function encodeItems(items: readonly MapItem[]): string {
  return items.map((item) => `${encodeShape(item.shape)}${FIELD_SEPARATOR}${item.name}`).join(AREA_SEPARATOR);
}

/** A shape from its kind and numbers, or null when they don't make one. */
function decodeShape(kind: string, text: string): DrawnShape | null {
  const parts = text.split(NUMBER_SEPARATOR);
  if (!parts.every((part) => NUMBER_PATTERN.test(part))) return null;
  const numbers = parts.map((part) => parseInt(part, BASE));
  if (kind === 'c' && numbers.length === NUMBERS_PER_CIRCLE) {
    const [centre] = placesFrom(numbers.slice(0, NUMBERS_PER_PLACE));
    return { kind: 'circle', centre: centre!, radiusKm: numbers[NUMBERS_PER_PLACE]! / RADIUS_SCALE };
  }
  const isWhole = numbers.length % NUMBERS_PER_PLACE === 0 && numbers.length <= MAX_CORNERS * NUMBERS_PER_PLACE;
  if (!isWhole || (kind !== 'p' && kind !== 'l')) return null;
  return { kind: kind === 'p' ? 'polygon' : 'line', corners: placesFrom(numbers) };
}

/** One area or line from the address, or null for one that can't be read or analysed. */
function decodeItem(text: string): MapItem | null {
  const [kind = '', numbers = '', ...nameParts] = text.split(FIELD_SEPARATOR);
  const shape = decodeShape(kind, numbers);
  const name = tidyName(nameParts.join(FIELD_SEPARATOR));
  return shape && name && !shapeProblem(shape) ? { name, shape } : null;
}

/** What an address draws, areas and lines each up to their most; any that can't be read are left out. */
export function decodeItems(text: string): MapItem[] {
  const items = text.split(AREA_SEPARATOR).map(decodeItem);
  return withinLimits(items.filter((item) => item !== null));
}

/** As many of these areas and lines as there can be at once, the first ones first. */
export function withinLimits(items: readonly MapItem[]): MapItem[] {
  const room = { areas: MAX_AREAS, lines: MAX_LINES };
  return items.filter((item) => (isArea(item) ? room.areas-- > 0 : room.lines-- > 0));
}
