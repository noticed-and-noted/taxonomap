<script setup lang="ts">
/**
 * One species in Analyse's picker: photo, names and tags, as one button that opens it in the chosen view.
 * The photo, when there is one, is its own button over the row's, opening the lightbox.
 */
import { useStore } from '@nanostores/vue';
import { ref } from 'vue';
import UiIcon from '~/components/atoms/UiIcon.vue';
import SpeciesThumb from '~/components/molecules/SpeciesThumb.vue';
import PhotoLightbox from '~/components/organisms/photos/PhotoLightbox.vue';
import type { AnalyseTag } from '~/lib/analyse/starting-species';
import type { UsableImage } from '~/lib/gbif';
import { $analyseView, analyseSpecies } from '~/stores/analyse';

defineProps<{
  speciesKey: number;
  /** The name the row leads with: the common name when there is one. */
  name: string;
  scientificName: string;
  tags: readonly AnalyseTag[];
  image: UsableImage | undefined;
  isPhotoPending: boolean;
}>();

const TAG_DOTS: Record<AnalyseTag, string> = {
  Migrates: 'var(--ramp-4)',
  'Partly migrates': 'var(--ramp-4)',
  Introduced: 'var(--range-introduced)',
  Invasive: 'var(--range-invasive)',
};

const view = useStore($analyseView);
const lightbox = ref<InstanceType<typeof PhotoLightbox>>();
</script>

<template>
  <!-- The photo button can't sit inside the row's button, so it lies over a spacer of the same size. -->
  <li class="relative border-b border-border last:border-b-0 hover:bg-surface-2">
    <button
      type="button"
      class="flex w-full items-center gap-2.5 py-2 pr-2 pl-3 text-left"
      @click="analyseSpecies(speciesKey, view)"
    >
      <!-- Context for screen readers, ahead of the visible names so voice control can say what it reads. -->
      <span class="sr-only">Show {{ view }} for</span>
      <span v-if="image && !isPhotoPending" class="size-11 shrink-0" aria-hidden="true" />
      <SpeciesThumb v-else :image="image" :pending="isPhotoPending" :name="name" class="size-11" />
      <span class="min-w-0 flex-1">
        <span class="block truncate text-sm">{{ name }}</span>
        <span v-if="name !== scientificName" class="sci-name block truncate text-[0.8125rem] text-muted">
          {{ scientificName }}
        </span>
        <span v-if="tags.length" class="mt-0.5 flex flex-wrap gap-x-2.5 text-[0.6875rem] text-subtle">
          <span v-for="tag in tags" :key="tag" class="inline-flex items-center gap-1">
            <span class="size-1.5 rounded-full" :style="{ background: TAG_DOTS[tag] }" aria-hidden="true" />
            {{ tag }}
          </span>
        </span>
      </span>
      <UiIcon name="chevron-right" size="1rem" class="flex-none text-subtle" />
    </button>

    <template v-if="image && !isPhotoPending">
      <button
        type="button"
        class="thumb absolute top-1/2 left-3 size-11 -translate-y-1/2 cursor-zoom-in rounded-sm"
        :aria-label="`Enlarge photo of ${name}`"
        @click="lightbox?.open(0)"
      >
        <SpeciesThumb :image="image" :pending="false" :name="name" class="block size-full" />
      </button>
      <PhotoLightbox ref="lightbox" :images="[image]" :name="name" />
    </template>
  </li>
</template>

<style scoped>
/* The photo's own hover, as in the species tables: a frame and a slight zoom. */
.thumb :deep(img) {
  transition: transform var(--dur-fast) var(--ease);
}

.thumb:hover {
  box-shadow: 0 0 0 1px var(--border-strong);
}

.thumb:hover :deep(img) {
  transform: scale(1.1);
}

.thumb:focus-visible {
  outline: 2px solid var(--focus);
  outline-offset: 2px;
}
</style>
