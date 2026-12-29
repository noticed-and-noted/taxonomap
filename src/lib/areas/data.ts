/** What GIS mode asks GBIF about a drawn area, and about each of several to compare them. */
import { facetsBySearches, MAX_FACET_SPECIES, type FacetCount, type OccurrenceFilter } from '~/lib/gbif';
import { areaCounts } from '~/lib/areaCounts';
import { threatenedSpecies } from '~/lib/stats/speciesLists';
import { areaWkt, type AreaShape } from './model';

/** An area's figures for the comparison table. */
export interface AreaFigures {
  records: number;
  /** Distinct species: GBIF's estimate, close but not exact for large counts. */
  species: number;
  /** As the Species tab lists them. */
  threatened: number;
  list: AreaSpecies;
}

/** An area's species with their records, most recorded first. */
export interface AreaSpecies {
  counts: FacetCount[];
  /** False when the area holds more species than one answer can. */
  isWhole: boolean;
}

/** An area's records under the map's filters. */
export function areaFilter(shape: AreaShape, filter: OccurrenceFilter): OccurrenceFilter {
  return { ...filter, geometry: areaWkt(shape) };
}

/**
 * All of an area's species with their records, in one request.
 * @throws GbifRequestError or GbifUnavailableError when GBIF cannot answer.
 */
export async function loadAreaSpecies(filter: OccurrenceFilter, signal?: AbortSignal): Promise<AreaSpecies> {
  const [counts] = await facetsBySearches([{ filter, field: 'speciesKey', size: MAX_FACET_SPECIES }], signal);
  return { counts: counts!, isWhole: counts!.length < MAX_FACET_SPECIES };
}

/**
 * Everything the comparison of areas shows of one.
 * @throws GbifRequestError or GbifUnavailableError when GBIF cannot answer.
 */
export async function loadAreaFigures(filter: OccurrenceFilter, signal: AbortSignal): Promise<AreaFigures> {
  const [{ records, species }, threatened, list] = await Promise.all([
    areaCounts(filter, signal),
    threatenedSpecies(filter, signal),
    loadAreaSpecies(filter, signal),
  ]);
  return { records, species, threatened: threatened.species.length, list };
}
