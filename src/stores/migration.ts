/**
 * Migration's months, loaded by `useMigrationMonths` while Analyse shows Migration, and the scale the map's cells take
 * from them when the measure evens out how much each month is recorded.
 */
import { atom, computed } from 'nanostores';
import type { RecordMeasure } from '~/lib/analyse/effort';
import { monthScale } from '~/lib/analyse/months';
import { $analyseMinRecords, $analyseMonth, $analyseTaxon, $analyseView } from './analyse';
import { $mode } from './mode';

/** The species' records each month, and the baseline's for the measure they were loaded for. */
export interface MigrationMonths {
  species: number[];
  /** The group's or every species' records each month; null for a measure that needs none. */
  baseline: number[] | null;
  /** The measure the months show: plain records when the one picked has no baseline (no group known). */
  measure: RecordMeasure;
}

/** The loaded months; null until loaded, and once Migration closes. */
export const $migrationMonths = atom<MigrationMonths | null>(null);

/**
 * What Migration's map multiplies each cell's records by, per million or by share of the species' own records, so
 * every month is coloured as an average month; null for plain records or the group share (which has its own colours).
 */
export const $migrationRecordScale = computed(
  [$mode, $analyseView, $migrationMonths, $analyseMonth],
  (mode, view, months, month) => recordScale(mode === 'analyse' && view === 'migration' ? months : null, month),
);

/** A month's record scale from the loaded months (see `$migrationRecordScale`); null for plain records or none. */
function recordScale(months: MigrationMonths | null, month: number): number | null {
  if (!months) return null;
  if (months.measure === 'species') return monthScale(months.species, month);
  if (months.measure === 'world' && months.baseline) return monthScale(months.baseline, month);
  return null;
}

/**
 * Migration's record scale for any month, as `$migrationRecordScale` gives the month on the map (a GIF's frames).
 * @returns The scale, or null for plain records or the group share.
 */
export function migrationRecordScaleAt(month: number): number | null {
  return recordScale(
    $mode.get() === 'analyse' && $analyseView.get() === 'migration' ? $migrationMonths.get() : null,
    month,
  );
}

/** The fewest records a hexagon on Migration's map needs to be drawn (Analyse's settings); null draws them all. */
export const $migrationMinRecords = computed(
  [$mode, $analyseView, $analyseTaxon, $analyseMinRecords],
  (mode, view, taxon, minRecords) => (mode === 'analyse' && view === 'migration' && taxon !== null ? minRecords : null),
);
