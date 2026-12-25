/** The Species tab's lists for a selection: everything found, not recorded since a year, new since it, and threatened. */
import { facetsBySearches, type OccurrenceFilter } from '~/lib/gbif';
import { loadAreaSpecies } from '~/lib/areas/data';
import { speciesNewSince, speciesNotSince, threatenedSpecies, type ListedSpecies } from '~/lib/stats/speciesLists';
import { SINCE_YEAR } from './years';

/** Which species to list. */
export const SPECIES_LISTS = ['found', 'gone', 'new', 'threatened'] as const;
export type SpeciesList = (typeof SPECIES_LISTS)[number];

/** How many are listed of a place with too many to list whole. */
export const MOST_RECORDED_LISTED = 500;

/** A list to load. */
export interface ListRequest {
  list: SpeciesList;
  filter: OccurrenceFilter;
  /** Whether the place has few enough species for its whole list; only `found` can do without. */
  isWhole: boolean;
}

/** Everything found, most recorded first, or as much as is listed of a place with too much. */
async function speciesFound({ filter, isWhole }: ListRequest, signal: AbortSignal): Promise<ListedSpecies[]> {
  const counts = isWhole
    ? (await loadAreaSpecies(filter, signal)).counts
    : (await facetsBySearches([{ filter, field: 'speciesKey', size: MOST_RECORDED_LISTED }], signal))[0]!;
  return counts.map(({ name, count }) => ({ key: Number(name), records: count }));
}

/**
 * Loads one of the lists.
 * @throws GbifRequestError or GbifUnavailableError when GBIF cannot answer.
 */
export async function loadSpeciesList(request: ListRequest, signal: AbortSignal): Promise<ListedSpecies[]> {
  const { list, filter } = request;
  const lastYearBefore = SINCE_YEAR - 1;
  if (list === 'gone') return speciesNotSince(filter, lastYearBefore, signal);
  if (list === 'new') return speciesNewSince(filter, lastYearBefore, signal);
  if (list === 'threatened') return (await threatenedSpecies(filter, signal)).species;
  return speciesFound(request, signal);
}
