/** The names and photos on Turf War's cards. */
import { loadNameIndex } from '~/lib/data/name-index';
import type { UsableImage } from '~/lib/gbif';
import { commonNames, photosForKeys, resolveNames } from '~/lib/species/groups';

/** What a card shows of its species. */
export interface Face {
  scientificName: string;
  commonName?: string;
  image?: UsableImage;
}

/** What to call a species: its English name, else its scientific one. */
export function faceName(face: Face | undefined): string {
  return face?.commonName ?? face?.scientificName ?? 'Unknown species';
}

/**
 * Names of some species, without their photos: enough to play with while those load. Scientific names come from the
 * baked index, else GBIF; English ones from iNaturalist or GBIF, else the index.
 */
export async function loadNames(keys: readonly number[], signal: AbortSignal): Promise<Map<number, Face>> {
  const index = await loadNameIndex();
  const unindexed = keys.filter((key) => !index?.get(key));
  const [resolved, common] = await Promise.all([resolveNames(unindexed, signal), commonNames(keys, signal)]);
  return new Map(
    keys.map((key) => {
      const indexed = index?.get(key);
      const commonName = common.get(key) ?? indexed?.commonName;
      const scientificName = indexed?.scientificName ?? resolved.get(key) ?? `Species ${key}`;
      return [key, { scientificName, ...(commonName && { commonName }) }];
    }),
  );
}

/** Each species' lead photo, the same one its page starts with; species without one are left out. */
export async function loadPhotos(keys: readonly number[], signal: AbortSignal): Promise<Map<number, UsableImage>> {
  const { images } = await photosForKeys(keys, signal);
  return images;
}
