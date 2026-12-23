/** The steps from "not well recorded" to "well recorded", from what has been found of the species likely in a place. */
import { FIRMNESS } from './groupMaps';

/** The steps; `unknown` has too few records to tell. */
export const RECORDING_STEPS = { unknown: 0, notWell: 1, patchily: 2, fairly: 3, well: 4 } as const;
export type RecordingStep = (typeof RECORDING_STEPS)[keyof typeof RECORDING_STEPS];

/** The least share of the likely species found for each step, best first. */
const STEP_SHARES: readonly [RecordingStep, number][] = [
  [RECORDING_STEPS.well, 0.8],
  [RECORDING_STEPS.fairly, 0.6],
  [RECORDING_STEPS.patchily, 0.4],
];
/** An estimate from few records reads low, which would flatter the place, so it can't reach the steps above these. */
const HIGHEST_STEP: Record<number, RecordingStep> = {
  [FIRMNESS.none]: RECORDING_STEPS.unknown,
  [FIRMNESS.thin]: RECORDING_STEPS.patchily,
  [FIRMNESS.low]: RECORDING_STEPS.fairly,
  [FIRMNESS.firm]: RECORDING_STEPS.well,
};

/**
 * The step a hexagon falls on.
 * @param richness The species likely to live there; 0 where there is no estimate.
 * @param firmness One of `FIRMNESS`.
 */
export function recordingStep(found: number, richness: number, firmness: number): RecordingStep {
  if (!richness) return RECORDING_STEPS.unknown;
  const share = found / richness;
  const step = STEP_SHARES.find(([, least]) => share >= least)?.[0] ?? RECORDING_STEPS.notWell;
  return Math.min(step, HIGHEST_STEP[firmness]!) as RecordingStep;
}
