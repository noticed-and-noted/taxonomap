/**
 * Areas in the page's address (`?ag=`), so a view can be shared. Each area is its kind, its numbers and its name:
 * `p_{corners}_{name}` or `c_{centre and radius}_{name}`, joined by `*`. Corners are whole ten-thousandths of a degree,
 * each written as its distance from the last in base 36, which keeps a detailed outline short.
 */
import { round, type LngLat } from '~/lib/gbif/params';
import {
  CORNER_DECIMALS,
  MAX_AREAS,
  MAX_CORNERS,
  MAX_NAME_LENGTH,
  RADIUS_DECIMALS,
  shapeProblem,
  type AreaShape,
  type MapArea,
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

/** A shape's kind and numbers. */
function encodeShape(shape: AreaShape): string {
  const isCircle = shape.kind === 'circle';
  const numbers = isCircle
    ? [...placeSteps([shape.centre]), Math.round(shape.radiusKm * RADIUS_SCALE)]
    : placeSteps(shape.corners);
  const text = numbers.map((value) => value.toString(BASE)).join(NUMBER_SEPARATOR);
  return `${isCircle ? 'c' : 'p'}${FIELD_SEPARATOR}${text}`;
}

/** Areas as the page's address holds them. */
export function encodeAreas(areas: readonly MapArea[]): string {
  return areas.map((area) => `${encodeShape(area.shape)}${FIELD_SEPARATOR}${area.name}`).join(AREA_SEPARATOR);
}

/** A shape from its kind and numbers, or null when they don't make one. */
function decodeShape(kind: string, text: string): AreaShape | null {
  const parts = text.split(NUMBER_SEPARATOR);
  if (!parts.every((part) => NUMBER_PATTERN.test(part))) return null;
  const numbers = parts.map((part) => parseInt(part, BASE));
  if (kind === 'c' && numbers.length === NUMBERS_PER_CIRCLE) {
    const [centre] = placesFrom(numbers.slice(0, NUMBERS_PER_PLACE));
    return { kind: 'circle', centre: centre!, radiusKm: numbers[NUMBERS_PER_PLACE]! / RADIUS_SCALE };
  }
  const isWhole = numbers.length % NUMBERS_PER_PLACE === 0 && numbers.length <= MAX_CORNERS * NUMBERS_PER_PLACE;
  return kind === 'p' && isWhole ? { kind: 'polygon', corners: placesFrom(numbers) } : null;
}

/** One area from the address, or null for one that can't be read or analysed. */
function decodeArea(text: string): MapArea | null {
  const [kind = '', numbers = '', ...nameParts] = text.split(FIELD_SEPARATOR);
  const shape = decodeShape(kind, numbers);
  const name = tidyName(nameParts.join(FIELD_SEPARATOR));
  return shape && name && !shapeProblem(shape) ? { name, shape } : null;
}

/** The areas in an address; any that can't be read are left out. */
export function decodeAreas(text: string): MapArea[] {
  const areas = text.split(AREA_SEPARATOR).map(decodeArea);
  return areas.filter((area) => area !== null).slice(0, MAX_AREAS);
}
