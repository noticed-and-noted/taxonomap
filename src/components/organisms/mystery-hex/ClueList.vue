<script setup lang="ts">
/** The animals recorded in the hexagon: those shown so far, and how many are still to come. */
import { computed, shallowRef, watch } from 'vue';
import SpeciesThumb from '~/components/molecules/SpeciesThumb.vue';
import { full, percent, pluralise } from '~/lib/format';
import { attribution, type UsableImage } from '~/lib/gbif';
import type { Clue } from '~/lib/mystery-hex/puzzles';
import { leadPhotos } from '~/lib/photos/taxon-photos';
import { aboutPath } from '~/lib/species/links';

const props = defineProps<{ clues: readonly Clue[]; shown: number; isOver: boolean }>();

/** The newest first while the round is on, so it needs no scrolling to on a phone. */
const shownClues = computed(() => {
  const shown = props.clues.slice(0, props.shown);
  return props.isOver ? shown : shown.reverse();
});
/** Photos by species key; null for a species without one. */
const photos = shallowRef<ReadonlyMap<number, UsableImage | null>>(new Map());

/** Loads the photos of clues as they appear, so a clue to come can't be read off the page's requests. */
async function loadPhotos(clues: readonly Clue[]) {
  const wanted = clues.filter(({ key }) => !photos.value.has(key));
  if (!wanted.length) return;
  const taxa = wanted.map(({ key }) => ({ key, rank: 'SPECIES' as const }));
  // A clue reads fine without its photo.
  const images = await leadPhotos(taxa).then(
    (found) => found.images,
    () => new Map<number, UsableImage>(),
  );
  photos.value = new Map([...photos.value, ...wanted.map(({ key }) => [key, images.get(key) ?? null] as const)]);
}
watch(shownClues, (clues) => void loadPhotos(clues), { immediate: true });

const credit = (key: number) => {
  const photo = photos.value.get(key);
  return photo ? attribution(photo) : undefined;
};
const shareWords = (share: number) => (share < 0.01 ? 'Under 1%' : percent(share));
</script>

<template>
  <ol class="grid gap-3" aria-label="Clues">
    <li v-for="clue in shownClues" :key="clue.key" class="flex items-center gap-3">
      <SpeciesThumb
        class="size-14"
        :image="photos.get(clue.key) ?? undefined"
        :pending="!photos.has(clue.key)"
        :name="clue.name"
        :title="credit(clue.key)"
      />
      <div class="min-w-0">
        <a v-if="isOver" :href="aboutPath(clue.key)" class="font-medium hover:text-accent">{{ clue.name }}</a>
        <p v-else class="font-medium">{{ clue.name }}</p>
        <p class="text-sm text-muted">{{ full(clue.records) }} {{ pluralise(clue.records, 'record') }} here</p>
        <template v-if="isOver">
          <p class="text-sm text-muted">{{ shareWords(clue.share) }} of its records worldwide</p>
          <p class="truncate text-xs text-subtle">{{ credit(clue.key) }}</p>
        </template>
      </div>
    </li>
    <li v-if="shown < clues.length" class="text-sm text-subtle">
      {{ clues.length - shown }} more {{ pluralise(clues.length - shown, 'clue') }}, one after each miss
    </li>
  </ol>
</template>
