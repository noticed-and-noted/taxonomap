/**
 * How well recorded a selection is, as a count of its hexagons on each step of the scale (an area has no single score),
 * and the gaps: the land hexagons recorded least well.
 */
import type { GridHex } from '~/lib/richness/hexGrid';
import { RECORDING_STEPS, type RecordingStep } from '~/lib/richness/steps';
import type { GroupRatings } from './ratings';

/** How many hexagons are on one step. */
export interface StepCount {
  step: RecordingStep;
  count: number;
  /** Of all the hexagons, 0 to 1. */
  share: number;
}

/** A hexagon that few have looked at. */
export interface Gap {
  hex: GridHex;
  step: RecordingStep;
}

/** Best first, as the bars are drawn. */
const STEPS_BEST_FIRST: readonly RecordingStep[] = [
  RECORDING_STEPS.well,
  RECORDING_STEPS.fairly,
  RECORDING_STEPS.patchily,
  RECORDING_STEPS.notWell,
  RECORDING_STEPS.unknown,
];
/** The least land, in percent, for a hexagon to be somewhere to go and look. */
const LEAST_LAND = 50;
/** The best recorded a hexagon can be and still be a gap. */
const BEST_GAP = RECORDING_STEPS.patchily;

/** Counts hexagons by step, best first; "too few records" only shows when there are some. */
export function countSteps(hexes: readonly GridHex[], ratings: GroupRatings): StepCount[] {
  const counts = new Map<RecordingStep, number>();
  for (const hex of hexes) {
    const { step } = ratings(hex);
    counts.set(step, (counts.get(step) ?? 0) + 1);
  }
  return STEPS_BEST_FIRST.map((step) => {
    const count = counts.get(step) ?? 0;
    return { step, count, share: hexes.length ? count / hexes.length : 0 };
  }).filter(({ step, count }) => step !== RECORDING_STEPS.unknown || count > 0);
}

/** The hexagons' average step, to put groups in order. */
export function averageStep(counts: readonly StepCount[]): number {
  return counts.reduce((total, { step, share }) => total + step * share, 0);
}

/** The share of hexagons that are at least fairly well recorded, 0 to 1. */
export function wellRecordedShare(counts: readonly StepCount[]): number {
  return counts.reduce((total, { step, share }) => (step >= RECORDING_STEPS.fairly ? total + share : total), 0);
}

/**
 * The land hexagons recorded patchily or worse, the worst first and, on the same step, the ones with fewest records.
 * @param landOf How much of a hexagon is land, in percent.
 */
export function findGaps(
  hexes: readonly GridHex[],
  ratings: GroupRatings,
  landOf: (hex: GridHex) => number,
  most: number,
): Gap[] {
  return hexes
    .filter((hex) => landOf(hex) >= LEAST_LAND)
    .map((hex) => ({ hex, ...ratings(hex) }))
    .filter(({ step }) => step <= BEST_GAP)
    .sort((left, right) => left.step - right.step || left.records - right.records)
    .slice(0, most)
    .map(({ hex, step }) => ({ hex, step }));
}
