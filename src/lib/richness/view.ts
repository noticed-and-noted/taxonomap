/** What the richness prototype shows: its bird groups, months, hex sizes, colour bins and words. */
import { compact } from '~/lib/format';
import { nice } from '~/lib/ramp';
import type { GridBox } from './gridSession';
import type { CountFilter } from './monthlyCounts';

/** What the hexes are coloured by. */
export type Measure = 'richness' | 'coverage';

/** A group of birds: a run of species numbers, which follow the taxonomy. */
export interface BirdGroup {
  id: string;
  label: string;
  firstSpecies: number;
  lastSpecies: number;
}

/** One more than the largest species number. */
export const SPECIES_COUNT = 10_899;

/** The groups to choose from, by order. */
export const BIRD_GROUPS: readonly BirdGroup[] = [
  { id: 'all', label: 'All birds', firstSpecies: 0, lastSpecies: SPECIES_COUNT - 1 },
  { id: 'songbirds', label: 'Songbirds and other perching birds', firstSpecies: 2863, lastSpecies: 9343 },
  { id: 'raptors', label: 'Hawks and eagles', firstSpecies: 0, lastSpecies: 262 },
  { id: 'owls', label: 'Owls', firstSpecies: 10_506, lastSpecies: 10_740 },
  { id: 'waterfowl', label: 'Ducks, geese and swans', firstSpecies: 263, lastSpecies: 487 },
  { id: 'shorebirds', label: 'Waders, gulls and auks', firstSpecies: 1165, lastSpecies: 1560 },
  { id: 'hummingbirds', label: 'Swifts and hummingbirds', firstSpecies: 488, lastSpecies: 965 },
  { id: 'woodpeckers', label: 'Woodpeckers and toucans', firstSpecies: 9472, lastSpecies: 9913 },
  { id: 'parrots', label: 'Parrots', firstSpecies: 10_082, lastSpecies: 10_464 },
];

export const FIRST_MONTH = 1;
export const LAST_MONTH = 12;
/** Records with no month given count only when every month does. */
const NO_MONTH = 1;

/**
 * The months from one to another as bits, over the new year when `from` is later.
 * @param from From 1.
 */
export function monthBits(from: number, to: number): number {
  if (from === FIRST_MONTH && to === LAST_MONTH) return 2 ** (LAST_MONTH + 1) - 1;
  let bits = 0;
  for (let month = FIRST_MONTH; month <= LAST_MONTH; month++) {
    const isWanted = from <= to ? month >= from && month <= to : month >= from || month <= to;
    if (isWanted) bits |= NO_MONTH << month;
  }
  return bits;
}

/** A group and months as a filter. */
export function filterOf({ firstSpecies, lastSpecies }: BirdGroup, from: number, to: number): CountFilter {
  return { firstSpecies, lastSpecies, months: monthBits(from, to) };
}

/** An H3 resolution the prototype has data for. */
export type HexLevel = 2 | 3 | 4 | 5;

/** How wide each resolution's hexes are, on average. */
export const HEX_WIDTH_KM: Record<HexLevel, number> = { 2: 317, 3: 120, 4: 45, 5: 17 };

/** Each resolution's packed file. */
export const GRID_FILES: Record<HexLevel, string> = {
  2: '/prototype/richness/world-2.bin',
  3: '/prototype/richness/world-3.bin',
  4: '/prototype/richness/europe-4.bin',
  5: '/prototype/richness/europe-5.bin',
};

/** Hexes are drawn at least this wide. */
const LEAST_PIXELS = 14;
/** A pixel at zoom 0 on the equator. */
const KM_PER_PIXEL = 78.27;
/** Where resolutions 4 and 5 have data. */
const WESTERN_EUROPE: GridBox = { west: -12, south: 41, east: 16, north: 62 };

/** The map's middle and zoom. */
export interface MapPlace {
  lng: number;
  lat: number;
  zoom: number;
}

/** Whether a place has the finer hexes. */
export function hasFineHexes({ lng, lat }: Pick<MapPlace, 'lng' | 'lat'>): boolean {
  const { west, south, east, north } = WESTERN_EUROPE;
  return lng >= west && lng <= east && lat >= south && lat <= north;
}

/** The finest resolution whose hexes are wide enough on screen, and that has data there. */
export function hexLevelAt(place: MapPlace): HexLevel {
  // The globe is drawn at its true size, so a zoom shows more detail away from the equator than on a flat map.
  const kmPerPixel = (KM_PER_PIXEL * Math.cos((place.lat * Math.PI) / 180)) / 2 ** place.zoom;
  const levels: HexLevel[] = hasFineHexes(place) ? [5, 4, 3] : [3];
  return levels.find((level) => HEX_WIDTH_KM[level] / kmPerPixel >= LEAST_PIXELS) ?? 2;
}

/** Records per species around a hex from which its estimate is firm; fewer reads low. */
export const FIRM_DEPTH = 300;
/** Below this, an estimate is about half of what it would be with more records. */
export const THIN_DEPTH = 30;

/** A hex holds about this many times the species of one a resolution finer. */
const LEVEL_STEP = 1.5;
const REFERENCE_LEVEL = 3;
/** The top bins fit all but the richest few firm hexes. */
const PEAK_SHARE = 0.97;
const LEAST_PEAK = 7;
const RICHNESS_SHARES = [0.1, 0.25, 0.4, 0.55, 0.7, 0.85];
const COVERAGE_BINS = [0.3, 0.5, 0.7, 0.8, 0.9, 0.95];

/**
 * The richness the colours are fitted to, as it would be at the reference resolution.
 * @param values A grid's answer (see gridSession.ts).
 * @param valuesPerCell How many numbers each cell has: richness first, records per species third.
 */
export function richnessPeak(values: Float32Array, valuesPerCell: number, level: HexLevel): number {
  const firm: number[] = [];
  for (let at = 0; at < values.length; at += valuesPerCell) {
    if (values[at + 2]! >= FIRM_DEPTH) firm.push(values[at]!);
  }
  firm.sort((left, right) => left - right);
  const top = firm[Math.floor(firm.length * PEAK_SHARE)] ?? 0;
  return Math.max(LEAST_PEAK, top / LEVEL_STEP ** (REFERENCE_LEVEL - level));
}

const TWO_FIGURES = 10;

/** Rounds to two significant figures. */
function tidy(value: number): number {
  const step = Math.max(1, nice(value / TWO_FIGURES / 2));
  return Math.max(1, Math.round(value / step) * step);
}

/** Where each colour after the first starts. */
export function binsFor(measure: Measure, peak: number, level: HexLevel): number[] {
  if (measure === 'coverage') return COVERAGE_BINS;
  const top = peak * LEVEL_STEP ** (REFERENCE_LEVEL - level);
  return RICHNESS_SHARES.map((share) => tidy(top * share));
}

/** Every other bin's label, from the first. */
export function binLabels(measure: Measure, bins: readonly number[]): string[] {
  const labels = bins.map((bin) => (measure === 'coverage' ? `${Math.round(bin * 100)}%` : bin.toLocaleString('en')));
  return [measure === 'coverage' ? '0%' : '0', ...labels].filter((_label, index) => index % 2 === 0);
}

/** One hex's numbers. */
export interface HexReading {
  richness: number;
  coverage: number;
  depth: number;
  records: number;
  found: number;
}

/** What a hex's tip says, a line each. */
export function readingLines({ richness, coverage, depth, records, found }: HexReading): string[] {
  const species = Math.round(richness).toLocaleString('en');
  const estimate = `${depth >= FIRM_DEPTH ? 'About' : 'At least'} ${species} species likely`;
  return [
    richness < 0 ? 'Too few records to estimate' : estimate,
    `${found.toLocaleString('en')} recorded, in about ${compact(records)} records`,
    `Coverage ${Math.round(coverage * 100)}%`,
  ];
}
