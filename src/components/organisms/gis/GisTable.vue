<script setup lang="ts">
/** The wide panel's table: hexagons, the drawn areas side by side, or species. */
import { useStore } from '@nanostores/vue';
import { computed } from 'vue';
import PanelTabs, { type PanelTab } from '~/components/atoms/PanelTabs.vue';
import type { SpeciesLists } from '~/composables/useSpeciesLists';
import type { OccurrenceFilter } from '~/lib/gbif';
import { $tableTab, type TableTab } from '~/stores/gis';
import GisAreaTable from './GisAreaTable.vue';
import GisHexTable from './GisHexTable.vue';
import GisSpecies from './GisSpecies.vue';

defineProps<{ filter: OccurrenceFilter | null; species: SpeciesLists; groupTitle: string }>();

const TABS: readonly PanelTab<TableTab>[] = [
  { value: 'hexagons', label: 'Hexagons' },
  { value: 'areas', label: 'Areas' },
  { value: 'species', label: 'Species' },
];
const storedTab = useStore($tableTab);
const tab = computed({ get: () => storedTab.value, set: (value: TableTab) => $tableTab.set(value) });
</script>

<template>
  <PanelTabs v-model="tab" :tabs="TABS" label="Table of" id-prefix="gis-table" />
  <div
    :id="`gis-table-panel-${tab}`"
    class="flex min-h-0 flex-1 flex-col"
    role="tabpanel"
    :aria-labelledby="`gis-table-tab-${tab}`"
  >
    <GisHexTable v-if="tab === 'hexagons'" />
    <GisAreaTable v-else-if="tab === 'areas'" :group-title="groupTitle" />
    <GisSpecies v-else-if="filter" :filter="filter" :species="species" is-table />
    <p v-else class="p-4 text-xs text-subtle">A line has no species of its own. Pick hexagons or an area.</p>
  </div>
</template>
