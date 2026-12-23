<script setup lang="ts">
/**
 * The results panel's Stats tab: what is worth knowing about a place. For a picked cell, how well recorded it is and
 * the species around it that it lacks; for any place, the species not recorded lately, threatened ones and new
 * ones, then its records by year and month. Each section loads as it scrolls into view. With no place picked, only the
 * charts show, as there is nothing to compare.
 */
import { computed, ref, type DeepReadonly } from 'vue';
import type { OccurrenceFilter } from '~/lib/gbif';
import { useRecording } from '~/composables/useRecording';
import { ringAreaKm2 } from '~/lib/map/ringArea';
import { groupRef, loadCatalogue } from '~/lib/richness/catalogue';
import { openRichness } from '~/stores/analyse-explore';
import type { HexGeometry } from '~/stores/map-messages';
import NearbySpecies from './NearbySpecies.vue';
import NewSpecies from './NewSpecies.vue';
import RecordingGroups from './RecordingGroups.vue';
import RecordingScale from './RecordingScale.vue';
import RecordsOverTime from './RecordsOverTime.vue';
import ThreatenedSpecies from './ThreatenedSpecies.vue';
import UnseenSpecies from './UnseenSpecies.vue';

const props = defineProps<{
  /** The place, with the filters. */
  area: OccurrenceFilter;
  /** The picked cell; null in Near me, or with none picked. */
  cell: DeepReadonly<HexGeometry> | null;
}>();

/** How far back the lists look at first. */
const DEFAULT_YEARS_BACK = 10;

const year = ref(new Date().getFullYear() - DEFAULT_YEARS_BACK);
const taxonKeys = computed(() => props.area.taxonKeys ?? []);
const { recording, error, reload } = useRecording(
  () => props.cell,
  () => taxonKeys.value,
);

/** Opens the rated hexagon and group in Analyse. */
async function showInAnalyse() {
  const { hex, overall } = recording.value!;
  // Should the names not load, Analyse opens on all life and says so itself.
  const catalogue = await loadCatalogue().catch(() => undefined);
  const [lng, lat] = hex.point;
  openRichness(catalogue ? groupRef(catalogue.table, overall.group) : null, [lng, lat, hex.level]);
}
</script>

<template>
  <div class="min-h-0 flex-1 overflow-y-auto overscroll-contain">
    <template v-if="cell">
      <RecordingScale
        v-if="recording !== null"
        class="border-b border-border"
        :recording="recording"
        :taxon-count="taxonKeys.length"
        :cell-area-km2="ringAreaKm2(cell.ring)"
        :error="error"
        @retry="reload"
        @analyse="showInAnalyse"
      />
      <NearbySpecies :area="area" :cell="cell" />
    </template>
    <template v-if="area.geometry">
      <UnseenSpecies v-model:year="year" :area="area" />
      <ThreatenedSpecies :area="area" />
      <NewSpecies v-model:year="year" :area="area" />
    </template>
    <p v-else class="m-4 mb-0 rounded-md bg-surface-2 p-3 text-sm text-muted">
      Pick a cell on the map to see how well recorded it is, and which species are rare, new or missing there.
    </p>
    <RecordsOverTime class="mt-2 border-t border-border" :area="area" />
    <RecordingGroups
      v-if="recording?.groups.length"
      class="border-t border-border"
      title="How well each group is recorded"
      :detail="`${recording.hex.widthKm} km hexagon`"
      :groups="recording.groups"
    />
  </div>
</template>
