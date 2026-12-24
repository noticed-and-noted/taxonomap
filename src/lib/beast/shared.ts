/** The beast a shared link names: the species alone, as the link says nothing of the record or whose beast it is. */
import type { UsableImage } from '~/lib/gbif';
import { photosForKeys } from '~/lib/species/groups';
import { loadBeastSpecies, type BeastSpecies } from './species';

export interface SharedBeast {
  species: BeastSpecies;
  photo: UsableImage | null;
}

/**
 * A shared link's species and its usual photo, not the one on the sender's card.
 * @throws When GBIF has no such species or can't be reached.
 */
export async function loadSharedBeast(key: number, signal: AbortSignal): Promise<SharedBeast> {
  const [species, photos] = await Promise.all([
    loadBeastSpecies(key, signal),
    // The page does without a photo it can't get.
    photosForKeys([key], signal).catch(() => null),
  ]);
  return { species, photo: photos?.images.get(key) ?? null };
}
