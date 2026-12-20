<script setup lang="ts">
/**
 * Analyse mode's panel: a side panel on desktop, a sheet on phones. With no species it shows the picker; with one,
 * a window titled with the species and its years, back to the picker and settings in its title bar, then the stats
 * strip, the Migration and Spread tabs and the countries.
 */
import { useStore } from '@nanostores/vue';
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import KeyHint from '~/components/atoms/KeyHint.vue';
import PanelTabs, { type PanelTab } from '~/components/atoms/PanelTabs.vue';
import IconMenu from '~/components/molecules/IconMenu.vue';
import QuietIconButton from '~/components/molecules/QuietIconButton.vue';
import ResponsivePanel from '~/components/molecules/ResponsivePanel.vue';
import { useAnalysePlayback } from '~/composables/useAnalysePlayback';
import { useAnalyseSpecies } from '~/composables/useAnalyseSpecies';
import { useMigrationMonths } from '~/composables/useMigrationMonths';
import { useSpreadBaselines } from '~/composables/useSpreadBaselines';
import { useSpreadCells } from '~/composables/useSpreadCells';
import { recordingGroup } from '~/lib/analyse/effort';
import { NO_RAIL_QUERY } from '~/lib/breakpoints';
import { getSpecies } from '~/lib/gbif';
import {
  $analyseGroup,
  $analyseTaxon,
  $analyseView,
  $analyseYears,
  ANALYSE_VIEWS,
  yearsIncluded,
  type AnalyseView,
} from '~/stores/analyse';
import { $analysePanelOpen } from '~/stores/mode';
import AnalyseCountries from './AnalyseCountries.vue';
import AnalyseDialTray from './AnalyseDialTray.vue';
import AnalyseFloatingPlayer from './AnalyseFloatingPlayer.vue';
import AnalyseMigration from './AnalyseMigration.vue';
import AnalyseSettings from './AnalyseSettings.vue';
import AnalyseStats from './AnalyseStats.vue';
import AnalyseSpread from './AnalyseSpread.vue';
import AnalyseSpeciesTable from './AnalyseSpeciesTable.vue';

const VIEW_LABELS = { migration: 'Migration', spread: 'Spread' } as const;
const VIEW_TABS: readonly PanelTab<AnalyseView>[] = ANALYSE_VIEWS.map((value) => ({
  value,
  label: VIEW_LABELS[value],
}));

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

/** On phones the countries are a third tab rather than under the chart, so the sheet needn't scroll past it. */
type PanelView = AnalyseView | 'countries';
const COUNTRIES_TAB: PanelTab<PanelView> = { value: 'countries', label: 'Countries' };

const view = useStore($analyseView);
const isCountriesTab = ref(false);
const shownTabs = computed(() => (hasTray.value ? [...VIEW_TABS, COUNTRIES_TAB] : VIEW_TABS));
const tabModel = computed({
  get: (): PanelView => (isCountriesTab.value && hasTray.value ? 'countries' : view.value),
  set: (next: PanelView) => {
    isCountriesTab.value = next === 'countries';
    if (next !== 'countries') $analyseView.set(next);
  },
});
const { commonName, scientificName, isMissing } = useAnalyseSpecies(taxon);
/** The name the species goes by, common where it has one: the window's title and the settings' share of its records. */
const shownName = computed(() => commonName.value ?? scientificName.value);
const analyseYears = useStore($analyseYears);
/** The scientific name under a common one (or why there is none), then the years included. */
const subtitle = computed(() => {
  if (taxon.value === null) return ['Pick a species'];
  const [first, last] = yearsIncluded(analyseYears.value);
  const name = isMissing.value ? 'Not found in GBIF' : commonName.value && scientificName.value;
  return [...(name ? [name] : []), `${first}–${last}`];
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
const closePanel = () => $analysePanelOpen.set(false);
</script>

<template>
  <div class="pointer-events-auto">
    <ResponsivePanel
      :title="taxon === null ? 'Analyse' : shownName"
      :subtitle="subtitle"
      :open="isOpen"
      flush
      collapsible
      tab-label="Analyse"
      @close="closePanel"
      @collapse="closePanel"
      @open="openPanel"
    >
      <template v-if="taxon !== null" #leading>
        <QuietIconButton icon="chevron-left" label="Change species" @click="$analyseTaxon.set(null)" />
      </template>
      <template v-if="taxon !== null" #actions>
        <IconMenu icon="sliders" label="Analysis settings" is-wide data-tour="analyse-settings">
          <AnalyseSettings :species-name="shownName" />
          <template #hints>
            <span>Applies as you change it</span>
            <span class="ml-auto flex items-center gap-1"><KeyHint keys="esc" />Close</span>
          </template>
        </IconMenu>
      </template>

      <AnalyseSpeciesTable v-if="taxon === null" />

      <!-- Fills the panel, so the country table takes the height the rest leaves. -->
      <div v-else class="flex min-h-full flex-col">
        <AnalyseStats />
        <PanelTabs v-model="tabModel" :tabs="shownTabs" label="Analysis" id-prefix="analysis" />

        <div class="flex flex-1 flex-col gap-4 p-4">
          <div
            v-show="tabModel !== 'countries'"
            :id="`analysis-panel-${view}`"
            role="tabpanel"
            :aria-labelledby="`analysis-tab-${view}`"
            data-tour="analyse-timeline"
          >
            <AnalyseMigration
              v-if="view === 'migration'"
              :loading="migrationLoad.loading.value"
              :error="migrationLoad.error.value"
              :playback="playback"
            />
            <AnalyseSpread
              v-else
              :loading="spreadLoad.loading.value"
              :error="spreadLoad.error.value ?? baselineLoad.error.value"
              :playback="playback"
            />
          </div>

          <!-- Shared by both views, so switching keeps the table as it is rather than loading it again. -->
          <AnalyseCountries
            v-show="!hasTray || tabModel === 'countries'"
            :id="hasTray ? 'analysis-panel-countries' : undefined"
            :role="hasTray ? 'tabpanel' : undefined"
            :aria-labelledby="hasTray ? 'analysis-tab-countries' : undefined"
            data-tour="analyse-countries"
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
