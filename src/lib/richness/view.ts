/** What the richness map shows: its hex sizes, colour bins and words. */
import { compact } from '~/lib/format';
import { nice } from '~/lib/ramp';
import { FIRMNESS, type HexLevel } from './groupMaps';

/** What the hexes are coloured by. */
export type Measure = 'richness' | 'coverage';

/** How wide each resolution's hexes are, on average. */
export const HEX_WIDTH_KM: Record<HexLevel, number> = { 2: 317, 3: 120, 4: 45, 5: 17 };

/** Hexes are drawn at least this wide. */
const LEAST_PIXELS = 14;
/** A pixel at zoom 0 on the equator. */
const KM_PER_PIXEL = 78.27;
const FINEST_FIRST: readonly HexLevel[] = [5, 4, 3];

/** The finest resolution whose hexes are wide enough on screen. */
export function hexLevelAt(lat: number, zoom: number): HexLevel {
  // The globe is drawn at its true size, so a zoom shows more detail away from the equator than on a flat map.
  const kmPerPixel = (KM_PER_PIXEL * Math.cos((lat * Math.PI) / 180)) / 2 ** zoom;
  return FINEST_FIRST.find((level) => HEX_WIDTH_KM[level] / kmPerPixel >= LEAST_PIXELS) ?? 2;
}

/** A hex holds about this many times the species of one a resolution finer. */
const LEVEL_STEP = 1.5;
/** The resolution the bake fits each group's colours at. */
const REFERENCE_LEVEL = 3;
/** Fewer would leave colours with no species between them. */
const LEAST_PEAK = 7;
const RICHNESS_SHARES = [0.1, 0.25, 0.4, 0.55, 0.7, 0.85];
const COVERAGE_BINS = [0.3, 0.5, 0.7, 0.8, 0.9, 0.95];
const TWO_FIGURES = 10;

/** Rounds to two significant figures. */
function tidy(value: number): number {
  const step = Math.max(1, nice(value / TWO_FIGURES / 2));
  return Math.max(1, Math.round(value / step) * step);
}

/**
 * Where each colour after the first starts.
 * @param peak The richness the group's colours are fitted to (`GroupTable.peaks`), so they hold still as the map moves.
 */
export function binsFor(measure: Measure, peak: number, level: HexLevel): number[] {
  if (measure === 'coverage') return COVERAGE_BINS;
  const top = Math.max(LEAST_PEAK, peak * LEVEL_STEP ** (REFERENCE_LEVEL - level));
  return RICHNESS_SHARES.map((share) => tidy(top * share));
}

/** Every other bin's label, from the first. */
export function binLabels(measure: Measure, bins: readonly number[]): string[] {
  const labels = bins.map((bin) => (measure === 'coverage' ? `${Math.round(bin * 100)}%` : bin.toLocaleString('en')));
  return [measure === 'coverage' ? '0%' : '0', ...labels].filter((_label, index) => index % 2 === 0);
}

/** One hex's numbers. */
export interface HexReading {
  /** -1 where there is no estimate. */
  richness: number;
  /** -1 where it can't be told. */
  coverage: number;
  firmness: number;
  records: number;
  found: number;
}

/** 1.645 standard deviations each way is 90% of cases. */
const NINETY_PERCENT = 1.645;
/** How far estimates of the unseen species miss, on a log scale, in the atlas tests: see docs/architecture.md. */
const UNSEEN_SPREAD = 0.8;

/** Rounds an estimate to two figures, as it is no surer than that, but never below the species found. */
function roughly(species: number, found: number): number {
  return Math.max(found, tidy(species));
}

/** The range the true number should fall in about nine times in ten. */
export function likelyRange(richness: number, found: number): [number, number] {
  const unseen = Math.max(0, richness - found);
  const factor = Math.exp(NINETY_PERCENT * Math.sqrt(UNSEEN_SPREAD ** 2 + 1 / Math.max(unseen, 1)));
  return [roughly(found + unseen / factor, found), roughly(found + unseen * factor, found)];
}

const count = (value: number) => value.toLocaleString('en');

function estimateLines({ richness, firmness, found }: HexReading): string[] {
  if (richness < 0) return ['Too few records to estimate'];
  const [low, high] = likelyRange(richness, found);
  return [
    `${firmness === FIRMNESS.firm ? 'About' : 'At least'} ${count(roughly(richness, found))} species likely`,
    ...(low < high ? [`Probably between ${count(low)} and ${count(high)}`] : []),
  ];
}

/** Just short of all of them is not all of them. */
const NEARLY_ALL = 0.995;

function coverageLine(coverage: number): string {
  const isNearlyAll = coverage >= NEARLY_ALL && coverage < 1;
  return `Coverage ${isNearlyAll ? 'over 99' : Math.round(coverage * 100)}%`;
}

/** What a hex's tip says, a line each. */
export function readingLines(reading: HexReading): string[] {
  const { coverage, records, found } = reading;
  return [
    ...estimateLines(reading),
    `${count(found)} recorded, in about ${compact(records)} records`,
    ...(coverage < 0 ? [] : [coverageLine(coverage)]),
  ];
}
