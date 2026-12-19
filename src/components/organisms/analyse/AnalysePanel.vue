<script setup lang="ts">
/**
 * Analyse mode's panel: a side panel on desktop, a sheet on phones. With no species it shows the picker; with one,
 * the species, the years included and the Migration and Spread tabs.
 */
import { useStore } from '@nanostores/vue';
import { onBeforeUnmount, onMounted, ref, watch } from 'vue';
import ResponsivePanel from '~/components/molecules/ResponsivePanel.vue';
import { useAnalysePlayback } from '~/composables/useAnalysePlayback';
import { useMigrationMonths } from '~/composables/useMigrationMonths';
import { useSpreadBaselines } from '~/composables/useSpreadBaselines';
import { useSpreadCells } from '~/composables/useSpreadCells';
import { recordingGroup } from '~/lib/analyse/effort';
import { NO_RAIL_QUERY } from '~/lib/breakpoints';
import { getSpecies } from '~/lib/gbif';
import { $analyseGroup, $analyseTaxon, $analyseView, ANALYSE_VIEWS } from '~/stores/analyse';
import { $analysePanelOpen } from '~/stores/mode';
import AnalyseCountries from './AnalyseCountries.vue';
import AnalyseDialTray from './AnalyseDialTray.vue';
import AnalyseFloatingPlayer from './AnalyseFloatingPlayer.vue';
import AnalyseMigration from './AnalyseMigration.vue';
import AnalyseSettings from './AnalyseSettings.vue';
import AnalyseSpread from './AnalyseSpread.vue';
import AnalyseSpeciesCard from './AnalyseSpeciesCard.vue';
import AnalyseSpeciesTable from './AnalyseSpeciesTable.vue';

const VIEW_LABELS = { migration: 'Migration', spread: 'Spread' } as const;

const isOpen = useStore($analysePanelOpen);
const taxon = useStore($analyseTaxon);
const view = useStore($analyseView);
/** The analysed species' name, as its card shows it, for the settings' share of its records. */
const speciesName = ref<string>();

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

const openPanel = () => $analysePanelOpen.set(true);
const closePanel = () => $analysePanelOpen.set(false);
</script>

<template>
  <div class="pointer-events-auto">
    <ResponsivePanel
      title="Analyse"
      :open="isOpen"
      collapsible
      tab-label="Analyse"
      @close="closePanel"
      @collapse="closePanel"
      @open="openPanel"
    >
      <AnalyseSpeciesTable v-if="taxon === null" />

      <!-- Fills the panel, so the country table takes the height the rest leaves. -->
      <div v-else class="flex min-h-full flex-col gap-4">
        <AnalyseSpeciesCard v-model:name="speciesName" :species-key="taxon" />
        <AnalyseSettings :species-name="speciesName" data-tour="analyse-settings" />

        <div role="tablist" aria-label="Analysis" class="flex gap-1 border-b border-border text-sm">
          <button
            v-for="viewName in ANALYSE_VIEWS"
            :key="viewName"
            role="tab"
            type="button"
            :aria-selected="view === viewName"
            class="-mb-px border-b-2 px-3 py-1.5"
            :class="view === viewName ? 'border-accent text-text' : 'border-transparent text-muted hover:text-text'"
            @click="$analyseView.set(viewName)"
          >
            {{ VIEW_LABELS[viewName] }}
          </button>
        </div>

        <div role="tabpanel" :aria-label="VIEW_LABELS[view]" data-tour="analyse-timeline">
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
        <AnalyseCountries data-tour="analyse-countries" />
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
