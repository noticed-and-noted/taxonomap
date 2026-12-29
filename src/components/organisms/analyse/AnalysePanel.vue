<script setup lang="ts">
/**
 * Analyse mode's panel: a side panel on desktop, a sheet on phones, with two tabs. Richness (RichnessPanel) is titled
 * with the species group it maps. Time series, with no species, shows the picker; with one, the window is titled with
 * the species and its years, with back to the picker and settings in its title bar.
 */
import { useStore } from '@nanostores/vue';
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import KeyHint from '~/components/atoms/KeyHint.vue';
import PanelTabs, { type PanelTab } from '~/components/atoms/PanelTabs.vue';
import IconMenu from '~/components/molecules/IconMenu.vue';
import QuietIconButton from '~/components/molecules/QuietIconButton.vue';
import ShareButton from '~/components/molecules/ShareButton.vue';
import ResponsivePanel from '~/components/molecules/ResponsivePanel.vue';
import { useAnalysePlayback } from '~/composables/useAnalysePlayback';
import { useAnalyseSpecies } from '~/composables/useAnalyseSpecies';
import { useMigrationMonths } from '~/composables/useMigrationMonths';
import { useRichnessGroup } from '~/composables/useRichnessGroup';
import { useSpreadBaselines } from '~/composables/useSpreadBaselines';
import { useSpreadCells } from '~/composables/useSpreadCells';
import { recordingGroup } from '~/lib/analyse/effort';
import { NO_RAIL_QUERY } from '~/lib/breakpoints';
import { coordinates, roundedKm } from '~/lib/format';
import { getSpecies } from '~/lib/gbif';
import { hexWidthKm } from '~/lib/richness/hexGrid';
import {
  $analyseGroup,
  $analyseTab,
  $analyseTaxon,
  $analyseYears,
  ANALYSE_TABS,
  showAnalyseTab,
  yearsIncluded,
  type AnalyseTab,
} from '~/stores/analyse';
import { $analyseCellPinned, $analyseCellPoint, $analysePanelOpen } from '~/stores/mode';
import { $richnessHex, $richnessPicking } from '~/stores/richness';
import RichnessPanel from '~/components/organisms/richness/RichnessPanel.vue';
import AnalyseDialTray from './AnalyseDialTray.vue';
import AnalyseFloatingPlayer from './AnalyseFloatingPlayer.vue';
import AnalyseSettings from './AnalyseSettings.vue';
import AnalyseSpeciesTable from './AnalyseSpeciesTable.vue';
import AnalyseTimeSeries from './AnalyseTimeSeries.vue';

const TAB_LABELS = { richness: 'Richness', series: 'Time series' } as const;
const TABS: readonly PanelTab<AnalyseTab>[] = ANALYSE_TABS.map((value) => ({ value, label: TAB_LABELS[value] }));

const isOpen = useStore($analysePanelOpen);
const taxon = useStore($analyseTaxon);
/** Below the rail breakpoint the timeline is a tray on the bottom row rather than a floating player. */
const hasTray = ref(false);
let railQuery: MediaQueryList | undefined;
const updateTray = () => (hasTray.value = !!railQuery?.matches);
onMounted(() => {
  railQuery = window.matchMedia(NO_RAIL_QUERY);
  updateTray();
  railQuery.addEventListener('change', updateTray);
});
onBeforeUnmount(() => railQuery?.removeEventListener('change', updateTray));

const tab = useStore($analyseTab);
const tabModel = computed({ get: () => tab.value, set: showAnalyseTab });
const isRichness = computed(() => tab.value === 'richness');
const { catalogue, group, error: groupError } = useRichnessGroup(() => isRichness.value);
const richnessHex = useStore($richnessHex);
const isPickingGroup = useStore($richnessPicking);
const { commonName, scientificName, isMissing } = useAnalyseSpecies(taxon);
/** The name the species goes by, common where it has one: the window's title and the settings' share of its records. */
const shownName = computed(() => commonName.value ?? scientificName.value);
const analyseYears = useStore($analyseYears);
const cellPoint = useStore($analyseCellPoint);
const title = computed(() => {
  if (isRichness.value) return group.value?.title ?? 'Richness';
  return taxon.value === null ? 'Analyse' : shownName.value;
});

/** Where the picked hexagon is and its size ("51.75° N, 1.26° W", "45 km wide"), while the panel shows it. */
function richnessSubtitle(): string[] {
  if (!richnessHex.value || isPickingGroup.value) return ['Pick a species group'];
  const [lng, lat, level] = richnessHex.value;
  return [coordinates(lng, lat), `${roundedKm(hexWidthKm(level, lat))} wide`];
}

/**
 * The years included, after why there is no name when GBIF has none, or before where a cell was picked on phones
 * ("52.50° N, 1.50° W"). The title alone names the species.
 */
const subtitle = computed(() => {
  if (isRichness.value) return richnessSubtitle();
  if (taxon.value === null) return ['Pick a species'];
  const [first, last] = yearsIncluded(analyseYears.value);
  const years = `${first}–${last}`;
  if (showsCell.value && cellPoint.value) return [years, coordinates(...cellPoint.value)];
  return isMissing.value ? ['Not found in GBIF', years] : [years];
});

// The group Migration's and Spread's effort settings compare the species with (its class, as GBIF files it).
watch(
  taxon,
  async (key, _previous, onCleanup) => {
    $analyseGroup.set(null);
    if (key === null) return;
    const controller = new AbortController();
    onCleanup(() => controller.abort());
    // Without it the setting has nothing to compare with, so it stays off (see AnalyseMigration).
    const usage = await getSpecies(key, controller.signal).catch(() => undefined);
    if (usage && !controller.signal.aborted) $analyseGroup.set(recordingGroup(usage));
  },
  { immediate: true },
);

// Loaded here, not in their tabs, so the map keeps its colours while the phone sheet is closed.
const spreadLoad = useSpreadCells();
const migrationLoad = useMigrationMonths();
const baselineLoad = useSpreadBaselines();

// Here, not in the tabs, so it keeps playing as the panel closes and the floating player takes over.
const playback = useAnalysePlayback();

const openPanel = () => $analysePanelOpen.set(true);

const closeCell = () => $analyseCellPinned.set(false);

/** The sheet holds the pinned cell's details, so they go with it. */
function closePanel() {
  closeCell();
  $analysePanelOpen.set(false);
}

const isCellPinned = useStore($analyseCellPinned);
/** On phones a pinned cell's details take the sheet's body; the map teleports them into it. */
const showsCell = computed(() => hasTray.value && isCellPinned.value);

// The sheet opens for a pinned cell and, if it was closed before, closes again with it.
let wasOpenBeforeCell = true;
watch(showsCell, (isShowing) => {
  if (isShowing) {
    wasOpenBeforeCell = isOpen.value;
    openPanel();
  } else if (!wasOpenBeforeCell) $analysePanelOpen.set(false);
});
</script>

<template>
  <div class="pointer-events-auto">
    <ResponsivePanel
      :title="title"
      :subtitle="subtitle"
      :open="isOpen"
      flush
      collapsible
      tab-label="Analyse"
      @close="closePanel"
      @collapse="closePanel"
      @open="openPanel"
    >
      <template v-if="isRichness && richnessHex" #leading>
        <QuietIconButton
          icon="chevron-left"
          :label="isPickingGroup ? 'Back to the hexagon' : 'Change species group'"
          @click="$richnessPicking.set(!isPickingGroup)"
        />
      </template>
      <template v-else-if="taxon !== null" #leading>
        <QuietIconButton v-if="showsCell" icon="chevron-left" label="Back to the analysis" @click="closeCell" />
        <QuietIconButton v-else icon="chevron-left" label="Change species" @click="$analyseTaxon.set(null)" />
      </template>
      <template v-if="taxon !== null" #actions>
        <ShareButton />
        <IconMenu icon="sliders" label="Analysis settings" is-wide data-tour="analyse-settings">
          <AnalyseSettings :species-name="shownName" />
          <template #hints>
            <span>Applies as you change it</span>
            <span class="ml-auto flex items-center gap-1"><KeyHint keys="esc" />Close</span>
          </template>
        </IconMenu>
      </template>

      <div v-if="showsCell" class="analyse-cell-sheet min-h-0 flex-1 overflow-y-auto overscroll-contain"></div>
      <div v-show="!showsCell" class="flex min-h-0 flex-1 flex-col">
        <PanelTabs v-model="tabModel" :tabs="TABS" label="Analyse" id-prefix="analyse" />
        <div
          :id="`analyse-panel-${tab}`"
          role="tabpanel"
          tabindex="-1"
          :aria-labelledby="`analyse-tab-${tab}`"
          class="flex min-h-0 flex-1 flex-col -outline-offset-2"
        >
          <RichnessPanel v-if="isRichness" :catalogue="catalogue" :group="group" :error="groupError" />
          <AnalyseSpeciesTable v-else-if="taxon === null" />
          <AnalyseTimeSeries
            v-else
            :playback="playback"
            :migration="{ loading: migrationLoad.loading.value, error: migrationLoad.error.value }"
            :spread="{
              loading: spreadLoad.loading.value,
              error: spreadLoad.error.value ?? baselineLoad.error.value,
            }"
          />
        </div>
      </div>
    </ResponsivePanel>
    <Transition name="player-fade">
      <AnalyseFloatingPlayer v-if="!isOpen && taxon !== null && !hasTray" :playback="playback" />
    </Transition>
    <!-- Deferred: the tray's place comes after this panel in ExplorerOverlay. -->
    <Teleport defer to=".phone-tray">
      <AnalyseDialTray v-if="!isOpen && taxon !== null && hasTray" :playback="playback" />
    </Teleport>
  </div>
</template>

<style scoped>
/* The player fades in as the panel goes, rising a little, and out as it returns. */
.player-fade-enter-active,
.player-fade-leave-active {
  transition:
    opacity var(--dur-slow) var(--ease),
    translate var(--dur-slow) var(--ease);
}
.player-fade-enter-from,
.player-fade-leave-to {
  opacity: 0;
  translate: 0 0.5rem;
}
</style>
