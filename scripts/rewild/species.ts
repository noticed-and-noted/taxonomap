/** Bakes one species of a valley: its GBIF key, its records nearby, a photo, and what backs each thing it eats. */
import type { Backing, Photo, Species } from '~/lib/rewild/types';
import type { Valley } from '~/lib/rewild/valleys';
import type { CastEntry } from './cast';
import { cachedJson } from './fetch';

const GBIF = 'https://api.gbif.org/v1';
const INAT = 'https://api.inaturalist.org/v1';
const GLOBI = 'https://api.globalbioticinteractions.org/interaction';
/** Far more years than any species has records for. */
const MOST_YEARS = 1000;

/** GBIF's keys for a species and the groups above it, nearest first. */
export interface Lineage {
  key: number;
  above: number[];
  family: string;
}

interface TaxonMatch {
  usageKey?: number;
  acceptedUsageKey?: number;
  matchType: string;
  genusKey?: number;
  familyKey?: number;
  orderKey?: number;
  classKey?: number;
  phylumKey?: number;
  family?: string;
}

/** Looks a scientific name up in GBIF. */
export async function lineageOf(scientific: string): Promise<Lineage> {
  const match = await cachedJson<TaxonMatch>(`${GBIF}/species/match?${new URLSearchParams({ name: scientific })}`);
  const key = match.acceptedUsageKey ?? match.usageKey;
  if (!key || match.matchType !== 'EXACT') throw new Error(`GBIF doesn't know ${scientific}`);
  const groups = [match.genusKey, match.familyKey, match.orderKey, match.classKey, match.phylumKey];
  return { key, above: groups.filter((group) => group !== undefined), family: match.family ?? '' };
}

/** How many records GBIF has of a species near a valley, and the year of the latest. */
async function recordsNear(key: number, valley: Valley): Promise<{ records: number; lastYear: number }> {
  const query = new URLSearchParams({
    taxonKey: `${key}`,
    geoDistance: `${valley.lat},${valley.lng},${valley.radiusKm}km`,
    hasGeospatialIssue: 'false',
    occurrenceStatus: 'PRESENT',
    limit: '0',
    facet: 'year',
    facetLimit: `${MOST_YEARS}`,
  });
  // A species in a zoo or a fossil bed was not living in the valley.
  for (const basis of ['HUMAN_OBSERVATION', 'MACHINE_OBSERVATION', 'OBSERVATION', 'PRESERVED_SPECIMEN', 'OCCURRENCE'])
    query.append('basisOfRecord', basis);
  const found = await cachedJson<{ count: number; facets: { counts: { name: string }[] }[] }>(
    `${GBIF}/occurrence/search?${query}`,
  );
  const years = found.facets[0]?.counts.map(({ name }) => Number(name)) ?? [];
  return { records: found.count, lastYear: Math.max(0, ...years) };
}

interface InatPhoto {
  medium_url: string | null;
  attribution_name?: string | null;
  attribution: string;
  license_code: string | null;
}

interface InatTaxon {
  id: number;
  name: string;
  default_photo: InatPhoto | null;
  taxon_photos?: { photo: InatPhoto }[];
}

const isOpen = (photo: InatPhoto | null): photo is InatPhoto => Boolean(photo?.license_code && photo.medium_url);

/** iNaturalist's lead photo of a species, or its next one that is openly licensed. */
async function photoOf(scientific: string): Promise<Photo | undefined> {
  const query = new URLSearchParams({ q: scientific, is_active: 'true', per_page: '10' });
  const search = await cachedJson<{ results: InatTaxon[] }>(`${INAT}/taxa?${query}`);
  const taxon = search.results.find((found) => found.name === scientific) ?? search.results[0];
  if (!taxon) return undefined;
  const details = await cachedJson<{ results: InatTaxon[] }>(`${INAT}/taxa/${taxon.id}`);
  const others = details.results[0]?.taxon_photos?.map(({ photo }) => photo) ?? [];
  const photo = [taxon.default_photo, ...others].find(isOpen);
  if (!photo) return undefined;
  const credit = photo.attribution_name ?? photo.attribution.replace(/^\(c\)\s*/, '').split(',')[0]!;
  return { url: photo.medium_url!, credit, licence: photo.license_code! };
}

const genusOf = (scientific: string) => scientific.split(' ')[0]!;

/** The names Global Biotic Interactions has for what one group feeds on within another. */
async function foodsOf(eater: string, eatenGroup: string): Promise<string[]> {
  const query = new URLSearchParams({ sourceTaxon: eater, targetTaxon: eatenGroup, type: 'json', limit: '2000' });
  for (const kind of ['eats', 'preysOn', 'visitsFlowersOf', 'pollinates']) query.append('interactionType', kind);
  query.append('field', 'target_taxon_name');
  const { data } = await cachedJson<{ data: [string | null][] }>(`${GLOBI}?${query}`);
  return data.map(([name]) => name ?? '');
}

/** How well Global Biotic Interactions backs one species feeding on another. */
async function backingOf(eater: string, eaten: string): Promise<Backing> {
  const names = await foodsOf(eater, genusOf(eaten));
  if (names.some((name) => name.startsWith(eaten))) return 'species';
  if (names.length) return 'relative';
  const { family } = await lineageOf(eaten);
  return (await foodsOf(genusOf(eater), family)).length ? 'relative' : 'none';
}

const GAIT_OF = { grass: 'rooted', flower: 'rooted', shrub: 'rooted', tree: 'rooted', fish: 'swims' } as const;

/** Everything the game needs to know about one species, or an error if it was never recorded near the valley. */
export async function bakeSpecies(entry: CastEntry, cast: readonly CastEntry[], valley: Valley): Promise<Species> {
  const { eats = [], helps = [], needs = {}, gives = {}, gait, drawnAs: _drawnAs, ...rest } = entry;
  const places = (names: readonly string[]) =>
    names.map((name) => {
      const place = cast.findIndex(({ scientific }) => scientific === name);
      if (place < 0) throw new Error(`${entry.english} names ${name}, which isn't in ${valley.name}`);
      return place;
    });
  const { key } = await lineageOf(entry.scientific);
  const { records, lastYear } = await recordsNear(key, valley);
  if (records === 0) throw new Error(`${entry.english} was never recorded near ${valley.name}`);
  const photo = await photoOf(entry.scientific);
  return {
    ...rest,
    ...{ key, records, lastYear, needs, gives },
    gait: gait ?? (GAIT_OF as Partial<Record<string, Species['gait']>>)[entry.kind] ?? 'walks',
    eats: places(eats),
    helps: places(helps),
    backing: await Promise.all(eats.map((name) => backingOf(entry.scientific, name))),
    ...(photo && { photo }),
  };
}
