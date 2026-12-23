/** The app's words for how well recorded a place is. */
import { full } from '~/lib/format';
import type { GroupRating } from '~/lib/richness/recording';
import type { RecordingStep } from '~/lib/richness/steps';

/** Each step as the headline. */
export const RECORDING_LABELS: Record<RecordingStep, string> = {
  0: 'Too few records to tell',
  1: 'Not well recorded',
  2: 'Patchily recorded',
  3: 'Fairly well recorded',
  4: 'Well recorded',
};

/** Each step in the groups' table, where the column already says "how well recorded". */
export const SHORT_RECORDING_LABELS: Record<RecordingStep, string> = {
  0: 'Too few records',
  1: 'Not well',
  2: 'Patchily',
  3: 'Fairly well',
  4: 'Well',
};

/** What each step says of the species still to be found; nothing where that can't be told. */
const STILL_TO_FIND: Record<RecordingStep, string> = {
  0: '',
  1: ' Most are probably still to be found.',
  2: ' Many more are likely.',
  3: ' More are likely.',
  4: ' A few more are likely.',
};

/** "6,572 species found". */
export const speciesCountText = (found: number): string => `${full(found)} species found`;

/** "6,572 species found so far. More are likely." */
export function speciesFoundText({ found, step }: Pick<GroupRating, 'found' | 'step'>): string {
  if (!found) return 'No species recorded since 1990.';
  return `${speciesCountText(found)} so far.${STILL_TO_FIND[step]}`;
}
