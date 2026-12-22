/**
 * Everything About shows on one taxon. The Wikipedia intro loads alongside the data, and the photos and name meanings
 * after it, as they need its rank and name; each shows as it lands, and a failed one is just left out.
 */
import { ref, shallowRef } from 'vue';
import type { UsableImage } from '~/lib/gbif';
import { taxonPhotos } from '~/lib/photos/taxon-photos';
import type { SpeciesData } from '~/lib/species/data';
import { nameMeaning, type NamePart } from '~/lib/species/etymology';
import { loadLiveSpecies } from '~/lib/species/live';
import { wikipediaIntro, type WikipediaIntro } from '~/lib/species/wikipedia';
import { useLatestLoad } from './useLatestLoad';

/**
 * Loads a taxon at once.
 * @returns What has loaded so far (`photos` is null while on the way), `error` when the data failed, and `reload` to try again.
 */
export function useAboutSpecies(taxonKey: number) {
  const data = shallowRef<SpeciesData | null>(null);
  const intro = shallowRef<WikipediaIntro | null>(null);
  const isIntroLoading = ref(false);
  const nameParts = shallowRef<NamePart[] | null>(null);
  const photos = shallowRef<UsableImage[] | null>(null);
  const { error, run } = useLatestLoad();

  async function loadIntro(signal: AbortSignal) {
    isIntroLoading.value = true;
    const found = await wikipediaIntro(taxonKey).catch(() => null);
    if (signal.aborted) return;
    intro.value = found;
    isIntroLoading.value = false;
  }

  async function loadPhotos({ rank }: SpeciesData, signal: AbortSignal) {
    const found = await taxonPhotos({ key: taxonKey, rank }, { signal }).catch(() => []);
    if (!signal.aborted) photos.value = found;
  }

  async function loadNameParts({ canonicalName }: SpeciesData, signal: AbortSignal) {
    const found = await nameMeaning(canonicalName).catch(() => null);
    if (!signal.aborted) nameParts.value = found;
  }

  function reload() {
    void run(async (signal) => {
      void loadIntro(signal);
      const loaded = await loadLiveSpecies(taxonKey);
      if (signal.aborted) return;
      data.value = loaded;
      void loadPhotos(loaded, signal);
      void loadNameParts(loaded, signal);
    });
  }

  reload();
  return { data, intro, isIntroLoading, nameParts, photos, error, reload };
}
