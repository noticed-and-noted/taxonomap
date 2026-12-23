/**
 * Everything About shows on one taxon. The Wikipedia intro loads alongside the data, and the photos, sounds and
 * name meanings as soon as the taxon's rank and name are in, not after its counts; each shows as it lands, and a
 * failed one is just left out.
 */
import { ref, shallowRef } from 'vue';
import type { UsableImage } from '~/lib/gbif';
import type { UsableSound } from '~/lib/gbif/licence';
import { taxonPhotos } from '~/lib/photos/taxon-photos';
import { taxonSounds } from '~/lib/photos/taxon-sounds';
import { isAnimal, type SpeciesData } from '~/lib/species/data';
import { nameMeaning, type NamePart } from '~/lib/species/etymology';
import { loadLiveIntro, loadLiveSpecies, loadLiveTaxon, type LiveTaxon } from '~/lib/species/live';
import type { WikipediaIntro } from '~/lib/species/wikipedia';
import { useLatestLoad } from './useLatestLoad';

/** The photos About shows at once. That many are shown without waiting for the rest, which only add to the lightbox. */
export const ABOUT_PHOTOS_SHOWN = 5;

/**
 * Loads a taxon at once.
 * @returns What has loaded so far (`photos` and `sounds` are null while on the way), `error` when the data failed, and `reload` to try again.
 */
export function useAboutSpecies(taxonKey: number) {
  const data = shallowRef<SpeciesData | null>(null);
  const intro = shallowRef<WikipediaIntro | null>(null);
  const isIntroLoading = ref(false);
  const nameParts = shallowRef<NamePart[] | null>(null);
  const photos = shallowRef<UsableImage[] | null>(null);
  const sounds = shallowRef<UsableSound[] | null>(null);
  const { error, run } = useLatestLoad();

  async function loadIntro(signal: AbortSignal) {
    isIntroLoading.value = true;
    const found = await loadLiveIntro(taxonKey).catch(() => null);
    if (signal.aborted) return;
    intro.value = found;
    isIntroLoading.value = false;
  }

  async function loadPhotos({ rank }: LiveTaxon, signal: AbortSignal) {
    const onPhotos = (found: UsableImage[]) => {
      if (!signal.aborted && found.length >= ABOUT_PHOTOS_SHOWN) photos.value = found;
    };
    const found = await taxonPhotos({ key: taxonKey, rank }, { signal, onPhotos }).catch(() => []);
    if (!signal.aborted) photos.value = found;
  }

  async function loadSounds({ rank, classification }: LiveTaxon, signal: AbortSignal) {
    const found = isAnimal(classification) ? await taxonSounds({ key: taxonKey, rank }, signal).catch(() => []) : [];
    if (!signal.aborted) sounds.value = found;
  }

  async function loadNameParts({ canonicalName }: LiveTaxon, signal: AbortSignal) {
    const found = await nameMeaning(canonicalName).catch(() => null);
    if (!signal.aborted) nameParts.value = found;
  }

  async function loadExtras(signal: AbortSignal) {
    // A taxon that fails to load fails the data too, which says so.
    const taxon = await loadLiveTaxon(taxonKey).catch(() => null);
    if (!taxon || signal.aborted) return;
    void loadPhotos(taxon, signal);
    void loadSounds(taxon, signal);
    void loadNameParts(taxon, signal);
  }

  function reload() {
    void run(async (signal) => {
      void loadIntro(signal);
      void loadExtras(signal);
      const loaded = await loadLiveSpecies(taxonKey);
      if (!signal.aborted) data.value = loaded;
    });
  }

  reload();
  return { data, intro, isIntroLoading, nameParts, photos, sounds, error, reload };
}
