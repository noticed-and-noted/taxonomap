<script setup lang="ts">
/** The Time series tab with a species open: its stats strip, the Migration and Spread tabs, and the countries under either. */
import { useStore } from '@nanostores/vue';
import { computed } from 'vue';
import PanelTabs, { type PanelTab } from '~/components/atoms/PanelTabs.vue';
import type { useAnalysePlayback } from '~/composables/useAnalysePlayback';
import type { UiErrorKind } from '~/lib/gbif';
import { $analyseView, ANALYSE_VIEWS, type AnalyseView } from '~/stores/analyse';
import AnalyseCountries from './AnalyseCountries.vue';
import AnalyseMigration from './AnalyseMigration.vue';
import AnalyseSpread from './AnalyseSpread.vue';
import AnalyseStats from './AnalyseStats.vue';

/** How a view's data is getting on. */
interface ViewLoad {
  loading: boolean;
  error: UiErrorKind | null;
}

defineProps<{
  playback: ReturnType<typeof useAnalysePlayback>;
  migration: ViewLoad;
  spread: ViewLoad;
}>();

const VIEW_LABELS = { migration: 'Migration', spread: 'Spread' } as const;
const VIEW_TABS: readonly PanelTab<AnalyseView>[] = ANALYSE_VIEWS.map((value) => ({
  value,
  label: VIEW_LABELS[value],
}));

const view = useStore($analyseView);
const tabModel = computed({
  get: () => view.value,
  set: (next: AnalyseView) => $analyseView.set(next),
});
</script>

<template>
  <!-- Fills the panel, so the country table takes the height the rest leaves; a short phone sheet scrolls to it.
       The results container folds the stats strip to one line when the panel is short, as Explore's does. -->
  <div class="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain [container:results/size]">
    <AnalyseStats />
    <PanelTabs v-model="tabModel" :tabs="VIEW_TABS" label="Analysis" id-prefix="analysis" />

    <div class="flex flex-1 flex-col gap-4 p-4">
      <div
        :id="`analysis-panel-${view}`"
        role="tabpanel"
        :aria-labelledby="`analysis-tab-${view}`"
        data-tour="analyse-timeline"
      >
        <AnalyseMigration
          v-if="view === 'migration'"
          :loading="migration.loading"
          :error="migration.error"
          :playback="playback"
        />
        <AnalyseSpread v-else :loading="spread.loading" :error="spread.error" :playback="playback" />
      </div>

      <!-- Shared by both views, so switching keeps the table as it is rather than loading it again. -->
      <AnalyseCountries data-tour="analyse-countries" />
    </div>
  </div>
</template>
