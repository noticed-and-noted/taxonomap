/**
 * How well a cell is recorded for each group of life most cells have. Recorders favour some groups, so one estimate
 * for all life follows the busiest group: each group gets its own, with the same gate and label as the cell's.
 * After Ruete's (2015) ignorance scores, a group with no records is unknown, never absent, and one under a set number
 * of records reads as thin.
 */
import { CELL_SPECIES_LIMIT, type ClassCount } from '~/lib/gbif';
import { canEstimate, chao1, finalSlope, recordingLevel, type RecordingLevel } from './richness';

/** Records below which a group reads as thin: Ruete's (2015) half-ignorance point, which he leaves to the user. */
const HALF_KNOWN_RECORDS = 1000;

/** The groups shown, each one or more GBIF classes, in a fixed order so cells read alike. */
const GROUPS: readonly { label: string; classKeys: readonly number[] }[] = [
  { label: 'Birds', classKeys: [212] },
  { label: 'Flowering plants', classKeys: [220, 196] },
  { label: 'Insects', classKeys: [216] },
  { label: 'Mammals', classKeys: [359] },
  { label: 'Mushrooms', classKeys: [186] },
  { label: 'Amphibians', classKeys: [131] },
];

/** One group's recording in a cell. */
export interface GroupRecording {
  label: string;
  records: number;
  species: number;
  /** True when the group has too few records to say much about it. */
  isThin: boolean;
  /** The group's own estimate, null when its species list is too thin or was cut short. */
  estimate: GroupEstimate | null;
}

/** A group's richness estimate, as the cell's but without the curve. */
export interface GroupEstimate {
  /** Chao1: the fewest species the group likely holds here. */
  species: number;
  level: RecordingLevel;
  /** New species per record, now. */
  slope: number;
}

/** A group's estimate from its species' record counts, or null when they can't support one. */
function groupEstimate(recordCounts: readonly number[]): GroupEstimate | null {
  const isWhole = recordCounts.length < CELL_SPECIES_LIMIT;
  if (!isWhole || !canEstimate(recordCounts)) return null;
  return { species: chao1(recordCounts), level: recordingLevel(recordCounts), slope: finalSlope(recordCounts) };
}

/**
 * Each group's records and species in a cell, how well known it is, and its own estimate.
 * @param classes The cell's records and species by class; a group missing from them has no records.
 */
export function recordingByGroup(classes: readonly ClassCount[]): GroupRecording[] {
  return GROUPS.map(({ label, classKeys }) => {
    const members = classes.filter((cellClass) => classKeys.includes(cellClass.key));
    const records = members.reduce((sum, cellClass) => sum + cellClass.records, 0);
    const species = members.reduce((sum, cellClass) => sum + cellClass.species, 0);
    const estimate = groupEstimate(members.flatMap((cellClass) => cellClass.speciesRecords));
    return { label, records, species, isThin: records < HALF_KNOWN_RECORDS, estimate };
  });
}
