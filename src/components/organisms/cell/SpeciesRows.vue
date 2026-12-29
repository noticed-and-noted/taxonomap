<script setup lang="ts">
/**
 * Rows of species, each linking to its About, with a photo that enlarges in a lightbox. The up and down arrows move
 * between rows. The `detail` slot replaces a row's bar and count.
 */
import { computed, nextTick, ref, shallowRef } from 'vue';
import PhotoLightbox from '~/components/organisms/photos/PhotoLightbox.vue';
import type { useRowDetails } from '~/composables/useRowDetails';
import type { SpeciesRow } from '~/lib/species/groups';
import { aboutPath } from '~/lib/species/links';
import ResultsSpeciesRow from './ResultsSpeciesRow.vue';

const props = defineProps<{
  rows: readonly SpeciesRow[];
  /** The rows' names and photos, looked up as they come into view. */
  details: ReturnType<typeof useRowDetails>;
  /** The list's accessible name. */
  label: string;
  /** The most records any listed species has, which fills the bar. */
  mostRecords?: number;
}>();
defineSlots<{ detail?: (props: { row: SpeciesRow }) => unknown }>();

/** The keys that step to the previous or next row. */
const ROW_KEYS: Record<string, number> = { ArrowDown: 1, ArrowUp: -1 };

const broken = ref(new Set<number>());
const lightbox = ref<InstanceType<typeof PhotoLightbox>>();
const lightboxRow = shallowRef<SpeciesRow | null>(null);
const lightboxPhotos = computed(() => {
  const photo = lightboxRow.value && photoOf(lightboxRow.value);
  return photo ? [photo] : [];
});

/** The name to show for a row: its common name, else its scientific name. */
function displayName(row: SpeciesRow) {
  return props.details.commonName(row) ?? props.details.sciName(row);
}

/** The scientific name under the common one; none when it is the row's only name. */
function secondName(row: SpeciesRow) {
  const { commonName, pendingCommonName, sciName } = props.details;
  return commonName(row) || pendingCommonName(row) ? sciName(row) : undefined;
}

/** The row's photo, unless it failed to load. */
function photoOf(row: SpeciesRow) {
  return broken.value.has(row.key) ? undefined : props.details.photoOf(row);
}

/** Up and down arrows focus the species before or after the focused row. */
function onListKey(event: KeyboardEvent) {
  const delta = ROW_KEYS[event.key];
  const item = event.target instanceof HTMLElement && event.target.closest('li');
  if (!delta || !item) return;
  event.preventDefault();
  const next = delta > 0 ? item.nextElementSibling : item.previousElementSibling;
  next?.querySelector('a')?.focus();
}

/** Opens the lightbox on a row's photo, once it has it as a prop. */
async function enlarge(row: SpeciesRow) {
  lightboxRow.value = row;
  await nextTick();
  lightbox.value?.open(0);
}
</script>

<template>
  <div>
    <ul :aria-label="label" @keydown="onListKey">
      <ResultsSpeciesRow
        v-for="row in rows"
        :key="row.key"
        :data-key="row.key"
        :name="displayName(row)"
        :scientific-name="secondName(row)"
        :records="row.records"
        :most-records="mostRecords ?? row.records"
        :photo="photoOf(row)"
        :is-photo-pending="details.pendingPhoto(row)"
        :is-name-pending="details.pendingName(row)"
        :is-common-name-pending="details.pendingCommonName(row)"
        :href="aboutPath(row.key)"
        @enlarge="enlarge(row)"
        @photo-broken="broken = new Set(broken).add(row.key)"
      >
        <template v-if="$slots.detail" #detail><slot name="detail" :row="row" /></template>
      </ResultsSpeciesRow>
    </ul>

    <PhotoLightbox
      ref="lightbox"
      :images="lightboxPhotos"
      :taxon="lightboxRow ? { key: lightboxRow.key, rank: 'SPECIES' } : undefined"
      :name="lightboxRow ? displayName(lightboxRow) : ''"
      :href="lightboxRow ? aboutPath(lightboxRow.key) : undefined"
    />
  </div>
</template>
