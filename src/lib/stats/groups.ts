/**
 * How well a cell is recorded for each group of life it holds, a group being a class, or the classes that share a
 * plain name. Recorders favour some groups, so one estimate for all life follows the busiest group: each group gets
 * its own, with the same gate and label as the cell's. After Ruete's (2015) ignorance scores, a group under a set
 * number of records reads as thin.
 */
import { CELL_SPECIES_LIMIT, type ClassCount } from '~/lib/gbif';
import { canEstimate, chao1, finalSlope, recordingLevel, type RecordingLevel } from './richness';

/** Records below which a group reads as thin: Ruete's (2015) half-ignorance point, which he leaves to the user. */
const HALF_KNOWN_RECORDS = 1000;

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

/** Groups the classes by their label, so classes sharing a plain name (the two flowering-plant classes) join. */
function classesByLabel(
  classes: readonly ClassCount[],
  labels: ReadonlyMap<number, string>,
): Map<string, ClassCount[]> {
  const byLabel = new Map<string, ClassCount[]>();
  for (const cellClass of classes) {
    const label = labels.get(cellClass.key) ?? `Class ${cellClass.key}`;
    byLabel.set(label, [...(byLabel.get(label) ?? []), cellClass]);
  }
  return byLabel;
}

/**
 * Each group's records and species in a cell, how well known it is, and its own estimate, the most recorded first.
 * @param classes The cell's records and species by class.
 * @param labels Each class's name, by its key.
 */
export function recordingByGroup(
  classes: readonly ClassCount[],
  labels: ReadonlyMap<number, string>,
): GroupRecording[] {
  const groups = [...classesByLabel(classes, labels)].map(([label, members]) => {
    const records = members.reduce((sum, cellClass) => sum + cellClass.records, 0);
    const species = members.reduce((sum, cellClass) => sum + cellClass.species, 0);
    const estimate = groupEstimate(members.flatMap((cellClass) => cellClass.speciesRecords));
    return { label, records, species, isThin: records < HALF_KNOWN_RECORDS, estimate };
  });
  return groups.sort((first, second) => second.records - first.records);
}

/** The columns the groups can be sorted by. */
export type GroupSortKey = 'label' | 'species' | 'likely' | 'records';

/** The fewest species a group likely holds, or null when it has too few records to estimate. */
export function likelySpecies({ estimate }: GroupRecording): number | null {
  return estimate ? Math.round(estimate.species) : null;
}

/** What each sort key compares. */
const SORT_VALUES: Record<GroupSortKey, (group: GroupRecording) => string | number | null> = {
  label: (group) => group.label,
  species: (group) => group.species,
  likely: likelySpecies,
  records: (group) => group.records,
};

/** Orders two sort values; text by the alphabet, numbers by size. */
function compareValues(first: string | number, second: string | number): number {
  if (typeof first === 'string' || typeof second === 'string') return String(first).localeCompare(String(second));
  return first - second;
}

/**
 * The groups ordered by a column, ties broken by name. Groups with no value (no estimate) come last either way.
 * @param isDescending True for the largest, or last in the alphabet, first.
 */
export function sortGroups(
  groups: readonly GroupRecording[],
  key: GroupSortKey,
  isDescending: boolean,
): GroupRecording[] {
  const direction = isDescending ? -1 : 1;
  const byLabel = (first: GroupRecording, second: GroupRecording) => first.label.localeCompare(second.label);
  return [...groups].sort((first, second) => {
    const firstValue = SORT_VALUES[key](first);
    const secondValue = SORT_VALUES[key](second);
    if (firstValue === null || secondValue === null)
      return Number(firstValue === null) - Number(secondValue === null) || byLabel(first, second);
    return direction * compareValues(firstValue, secondValue) || byLabel(first, second);
  });
}
