/** Loading a species in the browser, for the map's About and the client-rendered species page. */
import { loadNameIndex } from '~/lib/data/name-index';
import { loadSpeciesData, type SpeciesData } from './data';
import { withInatName } from './inat-name';

/**
 * A species' data, named as the search names it.
 * @throws GbifNotFoundError when GBIF has no such taxon.
 */
export async function loadLiveSpecies(speciesKey: number): Promise<SpeciesData> {
  const nameIndex = await loadNameIndex();
  const indexedName = (taxonKey: number) => nameIndex?.get(taxonKey)?.commonName ?? null;
  const speciesData = await loadSpeciesData(speciesKey, indexedName);
  // The index holds iNaturalist's names already; otherwise ask, sharing the gallery's match.
  return indexedName(speciesKey) ? speciesData : withInatName(speciesData);
}
