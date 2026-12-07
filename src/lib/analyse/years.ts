/** The years a species' records cover, for the range Analyse lets the viewer pick. */
import { occurrenceFacets, type OccurrenceFilter } from '~/lib/gbif';

/** More than every year GBIF holds a record in (1500 to now). */
const YEAR_FACET_LIMIT = 600;

/**
 * The species' mapped records each year (with coordinates and no location problems), whatever years the filter
 * holds, for the Years slider's chart. Records with no coordinates, often old specimens, never show on the map, so
 * they're left out.
 */
export async function mappedRecordsByYear(filter: OccurrenceFilter, signal: AbortSignal): Promise<Map<number, number>> {
  const { year: _years, ...allYears } = filter;
  const result = await occurrenceFacets({ ...allYears, georeferenced: true }, ['year'], {
    facetLimit: YEAR_FACET_LIMIT,
    signal,
  });
  return new Map((result.facets['year'] ?? []).map((facet) => [Number(facet.name), facet.count]));
}

/**
 * Mapped records of every species each year in `range` under `filter`'s other conditions (its taxa and years
 * ignored). Mapped, as the species' own totals are, so a rate per million compares like with like.
 */
export async function allRecordsByYear(
  filter: OccurrenceFilter,
  range: readonly [number, number],
  signal: AbortSignal,
): Promise<Map<number, number>> {
  const { year: _years, taxonKey: _taxon, taxonKeys: _taxa, ...everything } = filter;
  const result = await occurrenceFacets({ ...everything, year: range, georeferenced: true }, ['year'], {
    facetLimit: YEAR_FACET_LIMIT,
    signal,
  });
  return new Map((result.facets['year'] ?? []).map((facet) => [Number(facet.name), facet.count]));
}
