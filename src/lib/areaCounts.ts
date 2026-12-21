import { namedOccurrenceFacets, type OccurrenceFilter } from '~/lib/gbif';

/** How many records a filter matches, and how many distinct species they hold (GBIF's estimate). */
export interface AreaCounts {
  records: number;
  species: number;
}

/**
 * Records and distinct species for a filter, in one request.
 * @throws GbifRequestError or GbifUnavailableError when GBIF cannot answer.
 */
export async function areaCounts(filter: OccurrenceFilter, signal?: AbortSignal): Promise<AreaCounts> {
  // One species bucket is the least a facet query can ask for; only the distinct count is wanted.
  const facetAnswer = await namedOccurrenceFacets(filter, ['speciesKey'], {
    facetLimit: 1,
    distinct: ['speciesKey'],
    ...(signal && { signal }),
  });
  return { records: facetAnswer.count, species: facetAnswer.distinct?.speciesKey ?? 0 };
}
