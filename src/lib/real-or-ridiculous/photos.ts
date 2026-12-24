/** Photos of the species behind the names, from iNaturalist by the taxon IDs kept with them. */
import type { UsableImage } from '~/lib/gbif';
import { curatedImages, getTaxa } from '~/lib/inat/client';
import type { NameCard } from './game';

/** Names whose photos are asked for together. */
export const PHOTO_BATCH = 10;

/**
 * Each real name's photo, by name, in one request; a species with no openly licensed photo is left out. Made-up names
 * are never sent. A failed request gives no photos, as the game plays without them.
 */
export async function namePhotos(cards: readonly NameCard[], signal: AbortSignal): Promise<Map<string, UsableImage>> {
  const real = cards.filter((card) => card.isReal);
  if (!real.length) return new Map();

  const taxa = await getTaxa(
    real.map((card) => card.inatId),
    signal,
  ).catch(() => null);
  return new Map(
    real.flatMap((card): [string, UsableImage][] => {
      const taxon = taxa?.get(card.inatId);
      const [photo] = taxon ? curatedImages(taxon) : [];
      return photo ? [[card.name, photo]] : [];
    }),
  );
}
