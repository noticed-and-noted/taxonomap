import { namedOccurrenceFacets, type OccurrenceFilter } from '~/lib/gbif';
import { rangeFilter, resolveRange } from '~/lib/dates';

/** How much more (or less) there is than the year before: records, and distinct species. */
export interface YearTrend {
  records: number;
  species: number;
}

/** Records and distinct species within a date range, whatever dates the filter itself holds. */
async function totalsWithin(filter: OccurrenceFilter, eventDate: string, signal: AbortSignal) {
  const result = await namedOccurrenceFacets({ ...filter, year: undefined, eventDate }, ['speciesKey'], {
    limits: { speciesKey: 1 },
    distinct: ['speciesKey'],
    signal,
  });
  return { records: result.count, species: result.distinct?.speciesKey ?? 0 };
}

/**
 * The last 12 months against the 12 before them: records and species gained (positive) or lost (negative).
 * @throws GbifRequestError or GbifUnavailableError when GBIF cannot answer.
 */
export async function yearTrend(filter: OccurrenceFilter, signal: AbortSignal, today = new Date()): Promise<YearTrend> {
  const thisYear = rangeFilter({ preset: '1y' }, today).eventDate!;
  const yearAgo = resolveRange({ preset: '1y' }, today).from!;
  const twoYearsAgo = resolveRange({ preset: '2y' }, today).from!;

  const [recent, before] = await Promise.all([
    totalsWithin(filter, thisYear, signal),
    totalsWithin(filter, `${twoYearsAgo},${yearAgo}`, signal),
  ]);
  return { records: recent.records - before.records, species: recent.species - before.species };
}
