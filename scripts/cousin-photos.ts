/**
 * Rebuild src/data/closer-cousin/photos.json: `pnpm cousin-photos`.
 *
 * Closer Cousin's species are fixed, so their GBIF keys and photos are looked up once here rather than by every
 * player: a round then costs three photos and no API calls. Each photo is the first of iNaturalist's curated ones
 * that may be cropped onto a share card, so photos under a NoDerivatives licence are passed over.
 *
 * Species already in the file are kept as they are. To look one up again, delete its entry first.
 */
import { readFile, writeFile } from 'node:fs/promises';

import type { CousinRecord } from '~/lib/closer-cousin/photos';
import { SPECIES, type SpeciesId } from '~/lib/closer-cousin/species';
import { http, type InatImage } from '~/lib/gbif/server';
import { curatedImages, getTaxa, INAT_API_BASE, type InatTaxon } from '~/lib/inat/server';

const OUTPUT_FILE = 'src/data/closer-cousin/photos.json';
/** iNaturalist's open photos, whose host lets a canvas draw them. */
const OPEN_PHOTO_HOST = 'https://inaturalist-open-data.s3.amazonaws.com/';
/** iNaturalist asks for about one request a second. */
const SEARCH_GAP_MS = 1100;

/** Photos to use instead of the first, where that one is hard to make out at a glance. */
const PICKED_PHOTOS: Partial<Record<SpeciesId, number>> = {
  electricEel: 668738,
  kiwifruit: 134180580,
  limpet: 9015964,
  nautilus: 528405042,
  pea: 154111183,
  rafflesia: 101228662,
  seahorse: 359030814,
  tomato: 24450155,
};

/** iNaturalist's name for a species, where it isn't GBIF's. */
const INAT_NAMES: Partial<Record<SpeciesId, string>> = {
  bison: 'Bos bison',
  pea: 'Pisum sativum',
  rafflesia: 'Rafflesia arnoldi',
};

/** The species' key in GBIF's backbone, which its link to the map needs. */
async function gbifKey(name: string): Promise<number> {
  const match = await http().getJson<{ usageKey?: number; speciesKey?: number; rank?: string }>('/v1/species/match', {
    name,
    rank: 'SPECIES',
    strict: true,
  });
  const key = match.speciesKey ?? match.usageKey;
  if (!key) throw new Error(`GBIF has no species called ${name}`);
  return key;
}

/** iNaturalist's ID for the species; null when it has none of that exact name. */
async function inatId(name: string): Promise<number | null> {
  await new Promise((resolve) => setTimeout(resolve, SEARCH_GAP_MS));
  const query = new URLSearchParams({ q: name, rank: 'species', per_page: '10', fields: 'id,name' });
  const response = await fetch(`${INAT_API_BASE}/v2/taxa?${query}`);
  if (!response.ok) throw new Error(`iNaturalist answered ${response.status} for ${name}`);
  const { results } = (await response.json()) as { results: Pick<InatTaxon, 'id' | 'name'>[] };
  return results.find((taxon) => taxon.name === name)?.id ?? null;
}

/** The photo to show, or undefined when none is open to cropping. */
function photoOf(id: SpeciesId, taxon: InatTaxon | undefined): InatImage | undefined {
  const usable = (taxon ? curatedImages(taxon) : []).filter(
    ({ url, licence }) => url.startsWith(OPEN_PHOTO_HOST) && !licence.endsWith('-ND'),
  );
  return usable.find(({ photoId }) => photoId === PICKED_PHOTOS[id]) ?? usable[0];
}

/** Looks a species up on GBIF and iNaturalist. */
async function recordOf(id: SpeciesId): Promise<CousinRecord> {
  const { scientificName } = SPECIES[id];
  const key = await gbifKey(scientificName);
  const taxonId = await inatId(INAT_NAMES[id] ?? scientificName);
  const taxon = taxonId === null ? undefined : (await getTaxa([taxonId])).get(taxonId);
  const photo = photoOf(id, taxon);
  if (!photo) {
    console.log(`No open photo of ${scientificName}`);
    return { key };
  }
  const { photoId, url, licence, creator = 'iNaturalist' } = photo;
  return { key, photo: { id: photoId, url, licence, creator } };
}

const saved = JSON.parse(await readFile(OUTPUT_FILE, 'utf8')) as Partial<Record<SpeciesId, CousinRecord>>;
const records: Partial<Record<SpeciesId, CousinRecord>> = {};
for (const id of Object.keys(SPECIES) as SpeciesId[]) records[id] = saved[id] ?? (await recordOf(id));

await writeFile(OUTPUT_FILE, `${JSON.stringify(records, null, 2)}\n`);
console.log(`${Object.keys(records).length} species written to ${OUTPUT_FILE}`);
