/** Names and photos of Turf War's cards, loaded once per species: the names first, then the photos. */
import { onScopeDispose, shallowRef } from 'vue';
import type { UsableImage } from '~/lib/gbif';
import { type Face, loadNames, loadPhotos } from '~/lib/turf-war/faces';

/**
 * @returns `faces` (by species key; absent until named), `arePhotosPending` for a species, and `load` for more species.
 */
export function useCardFaces() {
  const faces = shallowRef<ReadonlyMap<number, Face>>(new Map());
  const photoless = shallowRef<ReadonlySet<number>>(new Set());
  const asked = new Set<number>();
  const controller = new AbortController();
  const { signal } = controller;

  function addPhotos(keys: readonly number[], photos: ReadonlyMap<number, UsableImage>) {
    const updated = new Map(faces.value);
    for (const key of keys) {
      const image = photos.get(key);
      const face = updated.get(key);
      if (image && face) updated.set(key, { ...face, image });
    }
    faces.value = updated;
    photoless.value = new Set([...photoless.value, ...keys.filter((key) => !photos.has(key))]);
  }

  async function load(speciesKeys: readonly number[]): Promise<void> {
    const keys = speciesKeys.filter((key) => !asked.has(key));
    if (!keys.length) return;
    for (const key of keys) asked.add(key);
    const names = await loadNames(keys, signal);
    if (signal.aborted) return;
    faces.value = new Map([...faces.value, ...names]);
    // A card without its photo still plays: it shows its initials.
    const photos = await loadPhotos(keys, signal).catch(() => new Map<number, UsableImage>());
    if (!signal.aborted) addPhotos(keys, photos);
  }

  const isPhotoPending = (key: number) => !faces.value.get(key)?.image && !photoless.value.has(key);

  onScopeDispose(() => controller.abort());

  return { faces, isPhotoPending, load };
}
