import { computed, ref, shallowRef, watch, type Ref } from 'vue';
import type { UsableImage } from '~/lib/gbif';
import { taxonPhotos, type PhotoTaxon } from '~/lib/photos/taxon-photos';

/**
 * The photos a lightbox shows: for a taxon, every photo on its page, looked up once the lightbox opens; until they
 * arrive (or when there is no taxon, or the lookup finds none) the photos it was given.
 * @param isOpen Whether the lightbox is open.
 * @param taxon The taxon the photo stands for, if any.
 * @param given The photos already to hand.
 * @returns The photos, and whether the taxon's are still on the way.
 */
export function useTaxonGallery(
  isOpen: Ref<boolean>,
  taxon: () => PhotoTaxon | undefined,
  given: () => readonly UsableImage[],
) {
  const found = shallowRef<UsableImage[]>([]);
  const isLoading = ref(false);

  watch(
    () => (isOpen.value ? taxon()?.key : undefined),
    async (key, _previous, onCleanup) => {
      found.value = [];
      isLoading.value = key !== undefined;
      if (key === undefined) return;
      const controller = new AbortController();
      onCleanup(() => controller.abort());
      // A failed lookup leaves the given photo, which is all the lightbox showed before.
      const photos = await taxonPhotos(taxon()!, { signal: controller.signal }).catch(() => []);
      if (controller.signal.aborted) return;
      found.value = photos;
      isLoading.value = false;
    },
  );

  const images = computed(() => (found.value.length ? found.value : given()));
  return { images, isLoading };
}
