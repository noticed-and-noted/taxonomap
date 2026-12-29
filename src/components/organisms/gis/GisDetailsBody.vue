<script setup lang="ts">
/** The panel under its title: records, species and size, then the tabs; or a line's length; or the table. */
import { useStore } from '@nanostores/vue';
import { computed } from 'vue';
import PanelTabs, { type PanelTab } from '~/components/atoms/PanelTabs.vue';
import InlineAlert from '~/components/molecules/InlineAlert.vue';
import StatsStrip, { type StatCell } from '~/components/molecules/StatsStrip.vue';
import type { useGisFigures } from '~/composables/useGisFigures';
import { areaKm2 } from '~/lib/areas/model';
import { sizeText } from '~/lib/areas/words';
import { full } from '~/lib/format';
import { sizeOfHexes } from '~/lib/gis/sizes';
import { amountText, hexagonsText } from '~/lib/gis/words';
import { $gisTab, $isTableOpen, type GisTab } from '~/stores/gis';
import { $countedHexes, $selection } from '~/stores/gis-selection';
import GisCoverage from './GisCoverage.vue';
import GisLine from './GisLine.vue';
import GisOverview from './GisOverview.vue';
import GisRecording from './GisRecording.vue';
import GisSpecies from './GisSpecies.vue';
import GisTable from './GisTable.vue';
import GisYears from './GisYears.vue';

const props = defineProps<{
  figures: ReturnType<typeof useGisFigures>;
  /** The rated group's name. */
  groupTitle: string;
}>();

const TABS: readonly PanelTab<GisTab>[] = [
  { value: 'overview', label: 'Overview' },
  { value: 'coverage', label: 'Coverage' },
  { value: 'years', label: 'Years' },
  { value: 'species', label: 'Species' },
];
const storedTab = useStore($gisTab);
const tab = computed({ get: () => storedTab.value, set: (value: GisTab) => $gisTab.set(value) });

const selection = useStore($selection);
const counted = useStore($countedHexes);
const isTableOpen = useStore($isTableOpen);

const filter = computed(() => props.figures.filter.value);
const totals = computed(() => props.figures.totals.value.value);
const coverage = computed(() => props.figures.coverage.value.value);
const comparison = computed(() => props.figures.comparison.value.value);
const comparisonError = computed(() => props.figures.comparison.error.value);
const linePlaces = computed(() => (selection.value.kind === 'line' ? selection.value.item.shape.corners : null));

/** The ground covered: an area's own, else its hexagons', once those at sea are known. */
const size = computed(() => {
  if (selection.value.kind === 'area') return areaKm2(selection.value.item.shape);
  const hexes = selection.value.kind === 'hexes' ? counted.value?.hexes : coverage.value?.hexes;
  return hexes && sizeOfHexes(hexes);
});
/** The size in words; undefined until it is known. */
const sizeWords = computed(() => {
  if (selection.value.kind === 'place') return 'One point';
  return size.value === undefined ? undefined : sizeText(size.value);
});
const cells = computed((): StatCell[] => {
  const hasFailed = props.figures.totals.error.value !== null;
  const text = (write: (value: number) => string, value: number | undefined) =>
    value === undefined ? (hasFailed ? '–' : null) : write(value);
  return [
    { label: 'Records', value: text(amountText, totals.value?.records), loadingLabel: 'Counting records' },
    { label: 'Species found', value: text(full, totals.value?.species), loadingLabel: 'Counting species' },
    { label: 'Size', value: sizeWords.value ?? null, loadingLabel: 'Measuring', loadingWidth: '5.5rem' },
  ];
});

const countText = computed(() => {
  const count = coverage.value?.hexes.length ?? 0;
  if (selection.value.kind === 'view') return `Counts the ${hexagonsText(count)} in view.`;
  if (selection.value.kind === 'place') return 'Counts the one hexagon around this place.';
  if (selection.value.kind === 'hexes') return `Counts the ${full(count)} picked hexagons.`;
  return `Counts the ${hexagonsText(count)} whose centre is inside. There is no single score for an area.`;
});
</script>

<template>
  <GisTable v-if="isTableOpen" :filter="filter" :species="figures.species" :group-title="groupTitle" />
  <GisLine v-else-if="linePlaces" :places="linePlaces" />
  <div v-else class="flex min-h-0 flex-1 flex-col [container:results/size] [contain:layout]">
    <StatsStrip class="gis-stats" :cells="cells" />
    <PanelTabs v-model="tab" :tabs="TABS" label="Details" id-prefix="gis" />
    <div
      :id="`gis-panel-${tab}`"
      role="tabpanel"
      :aria-labelledby="`gis-tab-${tab}`"
      class="flex min-h-0 flex-1 flex-col"
    >
      <GisSpecies v-if="tab === 'species'" :filter="filter" :species="figures.species" />
      <div v-else :key="tab" class="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        <InlineAlert
          v-if="figures.totals.error.value"
          class="m-4"
          :kind="figures.totals.error.value"
          @retry="figures.totals.retry"
        >
          The records here could not be counted.
        </InlineAlert>
        <template v-if="tab !== 'years'">
          <InlineAlert
            v-if="figures.coverage.error.value"
            class="m-4"
            :kind="figures.coverage.error.value"
            @retry="figures.coverage.retry"
          >
            How well recorded this is could not be loaded.
          </InlineAlert>
          <GisRecording
            v-else
            :coverage="coverage"
            :group="figures.rated.value"
            :title="groupTitle"
            :is-around="Boolean(counted?.isAround)"
          >
            <p v-if="tab === 'coverage'" class="mt-2.5 text-xs leading-relaxed text-subtle">{{ countText }}</p>
          </GisRecording>
        </template>
        <GisOverview
          v-if="tab === 'overview'"
          :gaps="figures.gaps.value"
          :group-title="groupTitle"
          :comparison="comparison"
          :comparison-error="comparisonError"
          :species="figures.species"
          @retry="figures.comparison.retry"
        />
        <GisCoverage
          v-else-if="tab === 'coverage'"
          :coverage="coverage"
          :gaps="figures.gaps.value"
          :group-title="groupTitle"
        />
        <GisYears
          v-else
          :filter="filter"
          :totals="totals"
          :is-too-large="figures.species.isTooLarge.value"
          :comparison="comparison"
          :comparison-error="comparisonError"
          @retry="figures.comparison.retry"
        />
      </div>
    </div>
  </div>
</template>

<style scoped>
/* A size is the longest of the three figures, so it takes the room it needs. */
.gis-stats:not(.is-folded) {
  grid-template-columns: 1fr 1.15fr max-content;
}
</style>
