<script setup lang="ts">
/** The panel's first tab: how well recorded the selection is, its biggest gaps, last year against usual, and species to look at. */
import { useStore } from '@nanostores/vue';
import { computed } from 'vue';
import SkeletonBlock from '~/components/atoms/SkeletonBlock.vue';
import UiIcon from '~/components/atoms/UiIcon.vue';
import CompareTable from '~/components/molecules/CompareTable.vue';
import InlineAlert from '~/components/molecules/InlineAlert.vue';
import type { SpeciesLists } from '~/composables/useSpeciesLists';
import { full } from '~/lib/format';
import type { UiErrorKind } from '~/lib/gbif';
import type { Gap } from '~/lib/gis/coverage';
import { MOST_LISTED_SPECIES, type YearComparison } from '~/lib/gis/figures';
import type { SpeciesList } from '~/lib/gis/speciesLists';
import { SINCE_YEAR } from '~/lib/gis/years';
import { $comparedYear, $gisTab, $speciesList } from '~/stores/gis';
import GisGapRow from './GisGapRow.vue';

const props = defineProps<{
  /** Null where there are none to look for: one hexagon, or while the ratings load. */
  gaps: readonly Gap[] | null;
  groupTitle: string;
  comparison: YearComparison | undefined;
  comparisonError: UiErrorKind | null;
  species: SpeciesLists;
}>();
const emit = defineEmits<{ retry: [] }>();

const SHOWN_GAPS = 3;

const year = useStore($comparedYear);
const isTooLarge = computed(() => props.species.isTooLarge.value);
const rows = computed(() => [
  { label: 'Records', figure: props.comparison?.records },
  { label: 'Species recorded', figure: props.comparison?.species },
]);

const LOOK_AT: readonly { list: SpeciesList; label: string }[] = [
  { list: 'gone', label: `Not recorded since ${SINCE_YEAR}` },
  { list: 'new', label: `New here since ${SINCE_YEAR}` },
  { list: 'threatened', label: 'Threatened' },
];
const loadOf = (list: SpeciesList) => props.species.lists.get(list)!;

function openList(list: SpeciesList) {
  $speciesList.set(list);
  $gisTab.set('species');
}
</script>

<template>
  <section v-if="gaps?.length" class="border-b border-border py-3.5">
    <h3 class="gis-heading">
      Biggest gaps
      <button type="button" class="gis-link" @click="$gisTab.set('coverage')">See all</button>
    </h3>
    <GisGapRow v-for="gap in gaps.slice(0, SHOWN_GAPS)" :key="gap.hex.place" class="min-h-9.5" :gap="gap" />
  </section>
  <p v-else-if="gaps" class="border-b border-border px-4 pt-3.5 pb-4 text-xs leading-relaxed text-subtle">
    No gaps for {{ groupTitle }}: every land hexagon here is fairly well recorded or better.
  </p>

  <section class="border-b border-border pt-3.5 pb-4">
    <h3 class="gis-heading">
      {{ year }} against usual
      <button type="button" class="gis-link" @click="$gisTab.set('years')">All years</button>
    </h3>
    <InlineAlert v-if="comparisonError" class="mx-4" :kind="comparisonError" @retry="emit('retry')">
      The years could not be compared.
    </InlineAlert>
    <div v-else class="px-4"><CompareTable :year="year" :rows="rows" /></div>
  </section>

  <section class="py-3.5">
    <h3 class="gis-heading">Species to look at</h3>
    <p v-if="isTooLarge" class="px-4 text-xs leading-relaxed text-subtle">
      There are more than {{ full(MOST_LISTED_SPECIES) }} species here, too many to go through. Zoom in, pick a few
      hexagons or draw an area.
    </p>
    <template v-else>
      <button
        v-for="{ list, label } in LOOK_AT"
        :key="list"
        type="button"
        class="gis-row min-h-9.5"
        @click="openList(list)"
      >
        <span class="flex-1">{{ label }}</span>
        <span v-if="loadOf(list).error.value" class="text-xs text-subtle">Could not be counted</span>
        <span v-else-if="loadOf(list).value.value" class="tabular-nums">{{
          full(loadOf(list).value.value!.length)
        }}</span>
        <SkeletonBlock v-else width="2.5rem" height="0.875rem" :label="`Counting ${label}`" />
        <UiIcon name="chevron-right" size="0.875rem" />
      </button>
    </template>
  </section>
</template>
