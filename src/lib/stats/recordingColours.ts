import type { RecordingLevel } from './richness';

/** The colour for each recording level, on the ring and beside each group in the table. */
export const RECORDING_COLOURS: Record<RecordingLevel, string> = {
  'poorly recorded': 'var(--iucn-cr)',
  'fairly recorded': 'var(--iucn-nt)',
  'well recorded': 'var(--iucn-scale-lc)',
};
