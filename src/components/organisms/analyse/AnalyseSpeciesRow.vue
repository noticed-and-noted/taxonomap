<script setup lang="ts">
/**
 * One species in Analyse's picker: photo, names and tags (hidden on phones), as one row that opens it in the chosen
 * view.
 * The photo, when there is one, is its own button over the row's, opening the lightbox.
 */
import { useStore } from '@nanostores/vue';
import DotTag from '~/components/atoms/DotTag.vue';
import ListRow from '~/components/atoms/ListRow.vue';
import UiIcon from '~/components/atoms/UiIcon.vue';
import SpeciesThumb from '~/components/molecules/SpeciesThumb.vue';
import EnlargeablePhoto from '~/components/organisms/photos/EnlargeablePhoto.vue';
import type { AnalyseTag } from '~/lib/analyse/starting-species';
import { SIDE_PANEL_QUERY } from '~/lib/breakpoints';
import type { UsableImage } from '~/lib/gbif';
import { $analyseView, analyseSpecies } from '~/stores/analyse';
import { $analysePanelOpen } from '~/stores/mode';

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

/** Analyses the species; on phones the sheet goes so the map shows it. */
function pick(speciesKey: number) {
  analyseSpecies(speciesKey, view.value);
  if (!window.matchMedia(SIDE_PANEL_QUERY).matches) $analysePanelOpen.set(false);
}
</script>

<template>
  <!-- The photo button can't sit inside the row's button, so it lies over a spacer of the same size. -->
  <li class="relative">
    <ListRow @click="pick(speciesKey)">
      <template #leading>
        <span v-if="image && !isPhotoPending" class="size-8 shrink-0" aria-hidden="true" />
        <SpeciesThumb v-else :image="image" :pending="isPhotoPending" :name="name" class="size-8" />
      </template>
      <!-- Context for screen readers, ahead of the visible names so voice control can say what it reads. -->
      <span class="sr-only">Show {{ view }} for</span>
      {{ name }}
      <template v-if="name !== scientificName" #subtitle>
        <span class="sci-name">{{ scientificName }}</span>
      </template>
      <template #trailing>
        <DotTag v-for="tag in tags" :key="tag" :dot="TAG_DOTS[tag]" class="max-sm:hidden">{{ tag }}</DotTag>
        <UiIcon name="chevron-right" size="1rem" class="flex-none text-subtle" />
      </template>
    </ListRow>

    <EnlargeablePhoto
      v-if="image && !isPhotoPending"
      :image="image"
      :name="name"
      :taxon="{ key: speciesKey, rank: 'SPECIES' }"
      class="absolute top-1/2 left-2 size-8 -translate-y-1/2"
    />
  </li>
</template>
