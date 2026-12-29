import { FACET_PAGE_SIZE, monthCounts, occurrenceFacets, type OccurrenceFilter } from '~/lib/gbif';

/** A place's records by when they were made. */
export interface RecordsOverTime {
  /** Each year with records and how many, oldest first. */
  years: [year: number, records: number][];
  /** Records in each month, January first. */
  months: number[];
}

/** Counts a place's records by year and month, in one request. */
export async function recordsOverTime(place: OccurrenceFilter, signal: AbortSignal): Promise<RecordsOverTime> {
  const { facets } = await occurrenceFacets(place, ['year', 'month'], { facetLimit: FACET_PAGE_SIZE, signal });
  const years = (facets['year'] ?? []).map(({ name, count }): [number, number] => [Number(name), count]);
  return { years: years.sort(([left], [right]) => left - right), months: monthCounts(facets['month'] ?? []) };
}
