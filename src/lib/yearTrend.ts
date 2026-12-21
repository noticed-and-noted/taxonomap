import { areaCounts } from '~/lib/areaCounts';
import { rangeFilter, resolveRange } from '~/lib/dates';
import type { OccurrenceFilter } from '~/lib/gbif';

/** How much more (or less) there is than the year before: records, and distinct species. */
export interface YearTrend {
  records: number;
  species: number;
}

/** Records and distinct species within a date range, whatever dates the filter itself holds. */
function countsWithin(filter: OccurrenceFilter, eventDate: string, signal: AbortSignal) {
  return areaCounts({ ...filter, year: undefined, eventDate }, signal);
}

/**
 * The last 12 months against the 12 before them: records and species gained (positive) or lost (negative).
 * @throws GbifRequestError or GbifUnavailableError when GBIF cannot answer.
 */
export async function yearTrend(filter: OccurrenceFilter, signal: AbortSignal, today = new Date()): Promise<YearTrend> {
  const lastTwelveMonths = rangeFilter({ preset: '1y' }, today).eventDate!;
  const yearAgo = resolveRange({ preset: '1y' }, today).from!;
  const twoYearsAgo = resolveRange({ preset: '2y' }, today).from!;

  const [recent, before] = await Promise.all([
    countsWithin(filter, lastTwelveMonths, signal),
    countsWithin(filter, `${twoYearsAgo},${yearAgo}`, signal),
  ]);
  return { records: recent.records - before.records, species: recent.species - before.species };
}
