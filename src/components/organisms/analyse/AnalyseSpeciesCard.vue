<script setup lang="ts">
/** The species being analysed: its photo (a button to see it bigger) and names, with Change to pick another. */
import { computed, ref, watch } from 'vue';
import SpeciesThumb from '~/components/molecules/SpeciesThumb.vue';
import EnlargeablePhoto from '~/components/organisms/photos/EnlargeablePhoto.vue';
import { STARTING_SPECIES } from '~/lib/analyse/starting-species';
import { getSpecies, GbifNotFoundError, type NameUsage, type Rank, type UsableImage } from '~/lib/gbif';
import { photosForTaxon } from '~/lib/species/groups';
import { $analyseTaxon } from '~/stores/analyse';

const props = defineProps<{ speciesKey: number }>();

/** The name the species goes by, common where it has one, so other parts of the panel can say it. */
const shownName = defineModel<string | undefined>('name');

const fromList = computed(() => STARTING_SPECIES.find((species) => species.key === props.speciesKey));
/** GBIF's name usage for a taxon opened from search or a link; null until it arrives, or if the lookup fails. */
const looked = ref<NameUsage | null>(null);
/** GBIF has no taxon with this key: a mistyped or stale link. */
const isMissing = ref(false);
const photo = ref<UsableImage>();
/** iNaturalist's common name, found on the way to the photo. */
const inatCommonName = ref<string>();
const isPhotoPending = ref(true);
/** The taxon's rank, once looked up. */
const taxonRank = ref<Rank>('SPECIES');

/**
 * The taxon's rank, from the starting list or GBIF: null when GBIF has no such taxon. A lookup that fails otherwise
 * guesses a species, as the picker offers, so the photo is still looked for.
 */
async function rankOf(key: number, signal: AbortSignal): Promise<Rank | null> {
  if (fromList.value) return 'SPECIES';
  try {
    looked.value = await getSpecies(key, signal);
    return looked.value.rank;
  } catch (error) {
    if (!(error instanceof GbifNotFoundError)) return 'SPECIES';
    isMissing.value = true;
    return null;
  }
}

/** Looks up the taxon, then its photo at its own rank, so a genus or class isn't matched as a species. */
async function showTaxon(key: number, signal: AbortSignal) {
  looked.value = null;
  isMissing.value = false;
  photo.value = undefined;
  inatCommonName.value = undefined;
  isPhotoPending.value = true;
  const rank = await rankOf(key, signal);
  if (signal.aborted) return;
  if (rank) taxonRank.value = rank;
  // A failed photo lookup leaves the initials: the analysis still works by key.
  const photos = rank && (await photosForTaxon({ key, rank }, signal).catch(() => undefined));
  if (signal.aborted) return;
  photo.value = photos?.images.get(key);
  inatCommonName.value = photos?.commonNames.get(key);
  isPhotoPending.value = false;
}

watch(
  () => props.speciesKey,
  (key, _previous, onCleanup) => {
    const controller = new AbortController();
    onCleanup(() => controller.abort());
    void showTaxon(key, controller.signal);
  },
  { immediate: true },
);

const scientificName = computed(
  () =>
    fromList.value?.scientificName ??
    looked.value?.canonicalName ??
    looked.value?.scientificName ??
    `Species ${props.speciesKey}`,
);
const commonName = computed(() => fromList.value?.commonName ?? inatCommonName.value ?? looked.value?.vernacularName);

watch(
  () => commonName.value ?? scientificName.value,
  (name) => (shownName.value = name),
  { immediate: true },
);
</script>

<template>
  <div class="flex items-center gap-3 rounded-md border border-border p-2">
    <EnlargeablePhoto
      v-if="photo && !isPhotoPending"
      :image="photo"
      :name="commonName ?? scientificName"
      :taxon="{ key: speciesKey, rank: taxonRank }"
      class="size-12 shrink-0"
    />
    <SpeciesThumb
      v-else
      :image="photo"
      :pending="isPhotoPending"
      :name="commonName ?? scientificName"
      class="size-12"
    />
    <span class="min-w-0 flex-1">
      <span class="block truncate">{{ commonName ?? scientificName }}</span>
      <span v-if="isMissing" class="block truncate text-[0.8125rem] text-muted">Not found in GBIF</span>
      <span v-else-if="commonName" class="sci-name block truncate text-[0.8125rem] text-muted">{{
        scientificName
      }}</span>
    </span>
    <button
      type="button"
      aria-label="Change species"
      class="change-button h-8 rounded-sm border border-border px-2.5 text-[0.8125rem] hover:bg-surface-2"
      @click="$analyseTaxon.set(null)"
    >
      Change
    </button>
  </div>
</template>

<style scoped>
@media (pointer: coarse) {
  .change-button {
    height: 2.75rem;
  }
}
</style>
