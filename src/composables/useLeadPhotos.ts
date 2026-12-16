/**
 * Lead photos for a changing set of taxa, with the common names iNaturalist gave on the way.
 * Each key is asked for once; lookups stop when the component goes.
 */
import { onScopeDispose, ref, watch } from 'vue';
import type { UsableImage } from '~/lib/gbif';
import { leadPhotos, type PhotoTaxon } from '~/lib/photos/taxon-photos';

/** Looks up photos for `taxa` as new ones appear. */
export function useLeadPhotos(taxa: () => readonly PhotoTaxon[]) {
  const images = ref(new Map<number, UsableImage>());
  const commonNames = ref(new Map<number, string>());
  const answered = ref(new Set<number>());
  const asked = new Set<number>();
  const controller = new AbortController();

  async function lookUp(current: readonly PhotoTaxon[]) {
    const ask = current.filter((taxon) => !asked.has(taxon.key));
    if (!ask.length) return;
    for (const taxon of ask) asked.add(taxon.key);
    // A failed lookup leaves the initials in place: the rows still work without photos.
    const found = await leadPhotos(ask, { signal: controller.signal }).catch(() => undefined);
    if (controller.signal.aborted) return;
    if (found) {
      images.value = new Map([...images.value, ...found.images]);
      commonNames.value = new Map([...commonNames.value, ...found.commonNames]);
    }
    answered.value = new Set([...answered.value, ...ask.map((taxon) => taxon.key)]);
  }

  watch(taxa, lookUp, { immediate: true });
  onScopeDispose(() => controller.abort());

  return {
    images,
    commonNames,
    /** Whether the key's photo is still on its way. */
    isPending: (key: number) => !answered.value.has(key),
  };
}
