/**
 * The names of the species being analysed, for its window's title: from the starting list when it is there, else
 * GBIF's name usage, with iNaturalist's common name (found with its photo) when GBIF has none.
 */
import { computed, ref, watch, type Ref } from 'vue';
import { STARTING_SPECIES } from '~/lib/analyse/starting-species';
import { getSpecies, GbifNotFoundError, type NameUsage, type Rank } from '~/lib/gbif';
import { photosForTaxon } from '~/lib/species/groups';

/**
 * @param speciesKey The taxon's GBIF key, or null with none picked.
 * @returns Its common name (undefined with none), scientific name, and whether GBIF has no such taxon.
 */
export function useAnalyseSpecies(speciesKey: Ref<number | null>) {
  const fromList = computed(() => STARTING_SPECIES.find((species) => species.key === speciesKey.value));
  /** GBIF's name usage for a taxon opened from search or a link; null until it arrives, or if the lookup fails. */
  const nameUsage = ref<NameUsage | null>(null);
  const isMissing = ref(false);
  const inatCommonName = ref<string>();

  /** The taxon's rank, from the list or GBIF: null when GBIF has no such taxon; a species when the lookup fails. */
  async function rankOf(key: number, signal: AbortSignal): Promise<Rank | null> {
    if (fromList.value) return 'SPECIES';
    try {
      nameUsage.value = await getSpecies(key, signal);
      return nameUsage.value.rank;
    } catch (error) {
      if (!(error instanceof GbifNotFoundError)) return 'SPECIES';
      isMissing.value = true;
      return null;
    }
  }

  async function lookUp(key: number, signal: AbortSignal) {
    const rank = await rankOf(key, signal);
    if (!rank || signal.aborted) return;
    // Without iNaturalist's name the title falls back to GBIF's: the analysis works by key.
    const photos = await photosForTaxon({ key, rank }, signal).catch(() => undefined);
    if (!signal.aborted) inatCommonName.value = photos?.commonNames.get(key);
  }

  watch(
    speciesKey,
    (key, _previous, onCleanup) => {
      nameUsage.value = null;
      isMissing.value = false;
      inatCommonName.value = undefined;
      if (key === null) return;
      const controller = new AbortController();
      onCleanup(() => controller.abort());
      void lookUp(key, controller.signal);
    },
    { immediate: true },
  );

  const scientificName = computed(
    () =>
      fromList.value?.scientificName ??
      nameUsage.value?.canonicalName ??
      nameUsage.value?.scientificName ??
      `Species ${speciesKey.value}`,
  );
  const commonName = computed(
    () => fromList.value?.commonName ?? inatCommonName.value ?? nameUsage.value?.vernacularName,
  );

  return { commonName, scientificName, isMissing };
}
