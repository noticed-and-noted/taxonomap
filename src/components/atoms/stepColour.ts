/** The map's colour for each step on the recording scale, for panels beside it. */
import type { RecordingStep } from '~/lib/richness/steps';

/** The ramp's stops as the map takes them (view.ts), "not well recorded" first. */
const STEP_STOPS = [1, 3, 5, 7];

/** A step's colour, as CSS; too few records to tell is grey, as on the map. */
export function stepColour(step: RecordingStep): string {
  return step ? `var(--ramp-${STEP_STOPS[step - 1]})` : 'color-mix(in srgb, var(--text-subtle) 45%, var(--surface))';
}
