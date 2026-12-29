/**
 * What is known of a dot's place from its records: whether they are only rounded to the square of a grid they were
 * recorded in, so that they share its middle, and the records' own words for where they are.
 */
import { coordinates } from '~/lib/format';
import type { FacetCount, Occurrence } from '~/lib/gbif';

/** The sides of the grids records are most often rounded to, in metres. */
const GRID_SIDES_M = [1_000, 2_000, 5_000, 10_000] as const;
/** From a square's middle to its corner, as a share of its side; sources give this or half the side as the uncertainty. */
const HALF_DIAGONAL = Math.SQRT1_2;
/** Sources round it: 707 m, 707.1 m or 710 m. */
const ROUNDING_SHARE = 0.02;
/** The least of a place's records that say so for the place to be called a square's middle. */
const MOST_SHARE = 0.5;
const METRES_PER_DEGREE = 111_320;
const YEARS_PER_DECADE = 10;

/** A corner of a square on the map. */
type Corner = [lng: number, lat: number];

/** The side of the grid square an uncertainty stands for, in metres; null for one that is no grid's. */
export function gridSideOf(uncertaintyM: number | undefined): number | null {
  if (!uncertaintyM) return null;
  const isNear = (expected: number) => Math.abs(uncertaintyM - expected) <= expected * ROUNDING_SHARE;
  return GRID_SIDES_M.find((side) => isNear(side * HALF_DIAGONAL) || uncertaintyM === side / 2) ?? null;
}

/** The grid most of a sample of records is rounded to, by its squares' side in metres; null when most are not. */
export function commonGridSide(records: readonly Occurrence[]): number | null {
  const sides = records.map((occurrence) => gridSideOf(occurrence.coordinateUncertaintyInMeters));
  const isMost = (side: number) => sides.filter((other) => other === side).length > records.length * MOST_SHARE;
  return GRID_SIDES_M.find(isMost) ?? null;
}

/** The uncertainties that stand for a grid square of a side, from the least to the most, in metres. */
export const gridUncertainties = (sideM: number): [number, number] => [
  sideM / 2,
  Math.ceil(sideM * HALF_DIAGONAL * (1 + ROUNDING_SHARE)),
];

/** Whether so many of a place's records are rounded that it is a square's middle rather than a spot. */
export const isMostlyRounded = (rounded: number, total: number): boolean => rounded > total * MOST_SHARE;

/** The outline of a square of ground around its middle. */
export function squareAround([lng, lat]: readonly [number, number, ...unknown[]], sideM: number): Corner[] {
  const up = sideM / 2 / METRES_PER_DEGREE;
  const across = up / Math.cos((lat * Math.PI) / 180);
  return [
    [lng - across, lat - up],
    [lng + across, lat - up],
    [lng + across, lat + up],
    [lng - across, lat + up],
    [lng - across, lat - up],
  ];
}

/** Where a record says it is, in words, else its coordinates. */
export function whereabouts({ locality, verbatimLocality, decimalLatitude, decimalLongitude }: Occurrence): string {
  const words = locality?.trim() || verbatimLocality?.trim();
  if (words) return words;
  return decimalLatitude === undefined || decimalLongitude === undefined
    ? 'Not given'
    : coordinates(decimalLongitude, decimalLatitude);
}

/** Records in a decade. */
export interface DecadeCount {
  /** Its first year. */
  decade: number;
  count: number;
}

/** Records by decade from a count for each year, oldest first, with the empty decades between. */
export function byDecade(years: readonly FacetCount[]): DecadeCount[] {
  const counts = new Map<number, number>();
  for (const { name, count } of years) {
    const decade = Math.floor(Number(name) / YEARS_PER_DECADE) * YEARS_PER_DECADE;
    counts.set(decade, (counts.get(decade) ?? 0) + count);
  }
  if (!counts.size) return [];
  const [first, last] = [Math.min(...counts.keys()), Math.max(...counts.keys())];
  const span = (last - first) / YEARS_PER_DECADE + 1;
  return Array.from({ length: span }, (_unused, index) => {
    const decade = first + index * YEARS_PER_DECADE;
    return { decade, count: counts.get(decade) ?? 0 };
  });
}
