/** Loading a species in the browser, for the map's About. */
import { loadNameIndex } from '~/lib/data/name-index';
import { getSpecies } from '~/lib/gbif';
import { bakedSpecies } from './baked';
import { classificationOf, loadSpeciesData, type CommonNameLookup, type SpeciesData } from './data';
import { inatNameOf } from './inat-name';
import { wikipediaIntro, type WikipediaIntro } from './wikipedia';

/** What the photos, sounds and name meanings are looked up by. */
export type LiveTaxon = Pick<SpeciesData, 'key' | 'rank' | 'canonicalName' | 'classification'>;

/**
 * The taxon itself, ahead of the rest of its data: the page's own on a pre-rendered page. Waits for the name index
 * too, as the iNaturalist IDs it holds save a search each.
 * @throws GbifNotFoundError when GBIF has no such taxon.
 */
export async function loadLiveTaxon(taxonKey: number): Promise<LiveTaxon> {
  const baked = bakedSpecies(taxonKey);
  if (baked) return baked.data;
  const [usage] = await Promise.all([getSpecies(taxonKey), loadNameIndex()]);
  return {
    key: taxonKey,
    rank: usage.rank,
    canonicalName: usage.canonicalName ?? usage.scientificName,
    classification: classificationOf(usage),
  };
}

/** The name index's common names, once it has loaded. */
async function indexedNames(): Promise<CommonNameLookup> {
  const nameIndex = await loadNameIndex();
  return (taxonKey) => nameIndex?.get(taxonKey)?.commonName ?? null;
}

/** iNaturalist's name for a taxon the index doesn't name (the index holds iNaturalist's names already), else null. */
async function unindexedName(taxonKey: number, commonNames: Promise<CommonNameLookup>): Promise<string | null> {
  const commonName = await commonNames;
  return commonName(taxonKey) ? null : inatNameOf(await loadLiveTaxon(taxonKey));
}

/**
 * A species' data, named as the search names it: the page's own on a pre-rendered page.
 * @throws GbifNotFoundError when GBIF has no such taxon.
 */
export async function loadLiveSpecies(speciesKey: number): Promise<SpeciesData> {
  const baked = bakedSpecies(speciesKey);
  if (baked) return baked.data;
  const commonNames = indexedNames();
  const [speciesData, inatName] = await Promise.all([
    loadSpeciesData(speciesKey, commonNames),
    unindexedName(speciesKey, commonNames),
  ]);
  return inatName ? { ...speciesData, commonName: inatName } : speciesData;
}

/** A taxon's Wikipedia intro: the page's own on a pre-rendered page. A bake that got none may have failed, so ask again. */
export async function loadLiveIntro(taxonKey: number): Promise<WikipediaIntro | null> {
  return bakedSpecies(taxonKey)?.intro ?? wikipediaIntro(taxonKey);
}
