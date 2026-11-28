/**
 * Migration's months: the species' records in each month of the year (Analyse's years added together), and how each
 * measure sets them against how much is recorded.
 */
import { monthCounts, MONTHS_IN_YEAR, occurrenceFacets, type OccurrenceFilter } from '~/lib/gbif';
import { perMillion, shareOf, type RecordMeasure } from './effort';

/** Records per month for a filter, January first. */
export async function recordsByMonth(filter: OccurrenceFilter, signal: AbortSignal): Promise<number[]> {
  const result = await occurrenceFacets(filter, ['month'], { facetLimit: MONTHS_IN_YEAR, signal });
  return monthCounts(result.facets['month'] ?? []);
}

/**
 * The records a measure compares the species' with each month: its group's, or every species'. Null when the measure
 * needs none (its own records are already loaded) or the group isn't known.
 */
export function baselineFilter(
  measure: RecordMeasure,
  filter: OccurrenceFilter,
  groupKey: number | null,
): OccurrenceFilter | null {
  if (measure === 'group') return groupKey === null ? null : { ...filter, taxonKey: groupKey };
  if (measure !== 'world') return null;
  const { taxonKey: _taxon, taxonKeys: _taxa, ...everything } = filter;
  return everything;
}

/**
 * Each month's bar under a measure: its records, its share of the group's that month, its records per million of
 * every species', or its share of its own records over the year.
 * @param baseline The baseline's records each month; null for a measure that needs none.
 */
export function monthValues(
  measure: RecordMeasure,
  species: readonly number[],
  baseline: readonly number[] | null,
): readonly number[] {
  if (measure === 'species') return species.map((count) => shareOf(count, sum(species)));
  if (measure === 'group' && baseline) return species.map((count, index) => shareOf(count, baseline[index] ?? 0));
  if (measure === 'world' && baseline) return species.map((count, index) => perMillion(count, baseline[index] ?? 0));
  return species;
}

/**
 * What a month's cell counts are multiplied by so the month reads as an average one: the months' mean total over
 * this month's. On the map's own record bins, a cell then shows its records as they'd be had the month been
 * recorded as much as the average month. 1 for a month with no records.
 * @param month 1 (January) to 12.
 */
export function monthScale(totals: readonly number[], month: number): number {
  const total = totals[month - 1] ?? 0;
  return total > 0 ? sum(totals) / totals.length / total : 1;
}

/** The counts added up. */
function sum(counts: readonly number[]): number {
  return counts.reduce((total, count) => total + count, 0);
}
