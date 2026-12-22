/** Loading a species in the browser, for the map's About. */
import { loadNameIndex } from '~/lib/data/name-index';
import { bakedSpecies } from './baked';
import { loadSpeciesData, type SpeciesData } from './data';
import { withInatName } from './inat-name';
import { wikipediaIntro, type WikipediaIntro } from './wikipedia';

/**
 * A species' data, named as the search names it: the page's own on a pre-rendered page.
 * @throws GbifNotFoundError when GBIF has no such taxon.
 */
export async function loadLiveSpecies(speciesKey: number): Promise<SpeciesData> {
  const baked = bakedSpecies(speciesKey);
  if (baked) return baked.data;
  const nameIndex = await loadNameIndex();
  const indexedName = (taxonKey: number) => nameIndex?.get(taxonKey)?.commonName ?? null;
  const speciesData = await loadSpeciesData(speciesKey, indexedName);
  // The index holds iNaturalist's names already; otherwise ask, sharing the gallery's match.
  return indexedName(speciesKey) ? speciesData : withInatName(speciesData);
}

/** A taxon's Wikipedia intro: the page's own on a pre-rendered page. A bake that got none may have failed, so ask again. */
export async function loadLiveIntro(taxonKey: number): Promise<WikipediaIntro | null> {
  return bakedSpecies(taxonKey)?.intro ?? wikipediaIntro(taxonKey);
}
