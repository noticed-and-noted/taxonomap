<script setup lang="ts">
/**
 * Analyse's view, Migration or Spread, as the window's pill tabs with a note on the one picked: the view the species
 * picked next opens in.
 */
import { useStore } from '@nanostores/vue';
import { computed } from 'vue';
import PanelTabs, { type PanelTab } from '~/components/atoms/PanelTabs.vue';
import { $analyseView, type AnalyseView } from '~/stores/analyse';

const VIEW_TABS: readonly PanelTab<AnalyseView>[] = [
  { value: 'migration', label: 'Migration' },
  { value: 'spread', label: 'Spread' },
];
const VIEW_NOTES: Record<AnalyseView, string> = {
  migration: 'Month by month, through a year',
  spread: 'Year by year, where it was recorded',
};

const storedView = useStore($analyseView);
const view = computed({ get: () => storedView.value, set: (next: AnalyseView) => $analyseView.set(next) });
</script>

<template>
  <PanelTabs v-model="view" :tabs="VIEW_TABS" label="View" id-prefix="analyse-view">
    <template #end>
      <span class="truncate text-xs text-subtle">{{ VIEW_NOTES[view] }}</span>
    </template>
  </PanelTabs>
</template>

<style scoped>
/* The note is for wider windows: on phones the tabs take the whole row, so its padding goes too. */
@media (max-width: 767px) {
  :deep(.end) {
    display: none;
  }
}
</style>
