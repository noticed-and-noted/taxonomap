/** The game's species on GBIF and their photos, looked up ahead of time by `pnpm cousin-photos`. */
import records from '~/data/closer-cousin/photos.json';
import type { AllowedLicence } from '~/lib/gbif/licence';
import type { InatImage } from '~/lib/gbif';
import type { SpeciesId } from './species';

/** What the script saves of each species. */
export interface CousinRecord {
  /** Its key in GBIF's backbone. */
  key: number;
  photo?: { id: number; url: string; licence: AllowedLicence; creator: string };
}

const RECORDS = records as Record<SpeciesId, CousinRecord>;

/** The species' GBIF key, for its link to the map. */
export const gbifKeyOf = (id: SpeciesId): number => RECORDS[id].key;

/** The species' photo; undefined where iNaturalist has none that is openly licensed. You are left without one too. */
export function photoOf(id: SpeciesId): InatImage | undefined {
  const { photo } = RECORDS[id];
  if (!photo || id === 'you') return undefined;
  return { source: 'inat', photoId: photo.id, url: photo.url, licence: photo.licence, creator: photo.creator };
}
