<script setup lang="ts">
/**
 * Areas mode: draw areas on the map and analyse what GBIF holds in them. With no areas, or while adding one, the panel
 * lists the ways to add one; with some, it is the picked area's figures over three tabs: its overview, its species, and
 * all the areas compared. The map's filters apply throughout.
 */
import { useStore } from '@nanostores/vue';
import { computed, onBeforeUnmount, ref, watch, watchEffect } from 'vue';
import Notice from '~/components/atoms/Notice.vue';
import PanelTabs, { type PanelTab } from '~/components/atoms/PanelTabs.vue';
import InlineAlert from '~/components/molecules/InlineAlert.vue';
import QuietIconButton from '~/components/molecules/QuietIconButton.vue';
import ResponsivePanel from '~/components/molecules/ResponsivePanel.vue';
import StatsStrip, { type StatCell } from '~/components/molecules/StatsStrip.vue';
import { useFilterLoads } from '~/composables/useFilterLoads';
import { recordDensity } from '~/lib/areas/csv';
import { loadAreaSummary } from '~/lib/areas/data';
import { measureShape } from '~/lib/areas/model';
import { densityText, perimeterText, sizeText } from '~/lib/areas/words';
import { SHEET_QUERY } from '~/lib/breakpoints';
import { compact, full } from '~/lib/format';
import { $areaFilters, $selectedAreaFilter } from '~/stores/area-filter';
import {
  $areaCountFailed,
  $areas,
  $areasPanelOpen,
  $areasTab,
  $areaTotal,
  $draft,
  $selectedAreaIndex,
  cancelDraft,
  type AreaTab,
} from '~/stores/areas';
import AreaCompare from './AreaCompare.vue';
import AreaDrawBar from './AreaDrawBar.vue';
import AreaExport from './AreaExport.vue';
import AreaOverview from './AreaOverview.vue';
import AreaPicker from './AreaPicker.vue';
import AreaSpeciesTab from './AreaSpeciesTab.vue';
import AreaTools from './AreaTools.vue';

const areas = useStore($areas);
const selectedIndex = useStore($selectedAreaIndex);
const selectedFilter = useStore($selectedAreaFilter);
const isPanelOpen = useStore($areasPanelOpen);
const draft = useStore($draft);
const storedTab = useStore($areasTab);
const tab = computed({ get: () => storedTab.value, set: (next: AreaTab) => $areasTab.set(next) });

const { loads: summaries, retry } = useFilterLoads(useStore($areaFilters), loadAreaSummary);
const selected = computed(() => areas.value[selectedIndex.value]);
const current = computed(() => summaries.value[selectedIndex.value]);
const summary = computed(() => current.value?.data ?? null);

/** The header's summary and the phone's bottom button show the selected area's records. */
watchEffect(() => {
  $areaTotal.set(summary.value?.records ?? null);
  $areaCountFailed.set(Boolean(current.value?.error));
});

/** Another area is being added to those there are. */
const isAdding = ref(false);
const showsTools = computed(() => !areas.value.length || isAdding.value);

/** What the last file read changed or left out; gone once another area is added or the areas change. */
const importNotes = ref<string[]>([]);
watch(areas, (now, before) => {
  importNotes.value = [];
  if (now.length > before.length) isAdding.value = false;
});

/** Runs after the areas have changed, so the notes outlive that change's clearing of the last ones. */
function onAdded(notes: string[]) {
  setTimeout(() => (importNotes.value = notes));
}

function stopAdding() {
  isAdding.value = false;
  cancelDraft();
}

/** On a phone the sheet covers the map, so it gets out of the way of drawing and comes back once that is over. */
watch(draft, (now, before) => {
  if (Boolean(now) === Boolean(before) || !window.matchMedia(SHEET_QUERY).matches) return;
  $areasPanelOpen.set(!now);
});

const openPanel = () => $areasPanelOpen.set(true);
const closePanel = () => $areasPanelOpen.set(false);
onBeforeUnmount(cancelDraft);

const subtitle = computed(() => {
  if (showsTools.value) return ['Add an area'];
  return areas.value.length > 1 ? [`${areas.value.length} areas`] : [];
});

const cells = computed((): StatCell[] => {
  const size = selected.value ? measureShape(selected.value.shape) : { km2: 0, perimeterKm: 0 };
  const found = summary.value;
  return [
    {
      label: 'Records',
      value: found && compact(found.records),
      loadingLabel: 'Counting records',
      detail: found ? densityText(recordDensity(found.records, size.km2)) : undefined,
    },
    {
      label: 'Species',
      value: found && full(found.species),
      loadingLabel: 'Counting species',
      detail: found ? `${full(found.threatened)} threatened` : undefined,
    },
    { label: 'Size', value: sizeText(size.km2), loadingLabel: '', detail: perimeterText(size) },
  ];
});

const TABS: readonly PanelTab<AreaTab>[] = [
  { value: 'overview', label: 'Overview' },
  { value: 'species', label: 'Species' },
  { value: 'compare', label: 'Compare' },
];
</script>

<template>
  <div class="areas-explorer pointer-events-none absolute inset-0 z-10">
    <AreaDrawBar />
    <div class="pointer-events-auto">
      <ResponsivePanel
        title="Areas"
        :subtitle="subtitle"
        :open="isPanelOpen"
        collapsible
        flush
        tab-label="Areas"
        @close="closePanel"
        @collapse="closePanel"
        @open="openPanel"
      >
        <template v-if="isAdding && areas.length" #leading>
          <QuietIconButton icon="chevron-left" label="Back to your areas" @click="stopAdding" />
        </template>

        <AreaTools v-if="showsTools" @added="onAdded" />
        <div v-else class="flex min-h-0 flex-1 flex-col [container:results/size] [contain:layout]">
          <AreaPicker @add="isAdding = true" />
          <Notice v-if="importNotes.length" class="mx-3 mt-2 shadow-none" action="Dismiss" @act="importNotes = []">
            {{ importNotes.join(' ') }}
          </Notice>
          <StatsStrip :cells="cells" />
          <PanelTabs v-model="tab" :tabs="TABS" label="Area analysis" id-prefix="areas" />
          <div
            :id="`areas-panel-${tab}`"
            role="tabpanel"
            :aria-labelledby="`areas-tab-${tab}`"
            class="flex min-h-0 flex-1 flex-col"
            :class="{ 'overflow-y-auto overscroll-contain': tab !== 'species' }"
          >
            <InlineAlert v-if="current?.error" class="m-4" :kind="current.error" @retry="retry">
              This area could not be analysed.
            </InlineAlert>
            <template v-else-if="tab === 'overview'">
              <AreaOverview :summary="summary" />
              <AreaExport v-if="summary" class="px-4 pb-4" :summaries="summaries" />
            </template>
            <AreaSpeciesTab v-else-if="tab === 'species'" :area="selectedFilter" />
            <AreaCompare v-else :summaries="summaries" />
          </div>
        </div>
      </ResponsivePanel>
    </div>
  </div>
</template>
