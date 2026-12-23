<script setup lang="ts">
/**
 * The results panel's Stats tab: how well recorded a picked cell is, then any place's records by year and month. The
 * species worth looking at in a place are in Analyse's Richness tab, which the rating links to.
 */
import { computed, type DeepReadonly } from 'vue';
import type { OccurrenceFilter } from '~/lib/gbif';
import { useRecording } from '~/composables/useRecording';
import { ringAreaKm2 } from '~/lib/map/ringArea';
import { groupRef, loadCatalogue } from '~/lib/richness/catalogue';
import { openRichness } from '~/stores/analyse-explore';
import type { HexGeometry } from '~/stores/map-messages';
import RecordingGroups from './RecordingGroups.vue';
import RecordingScale from './RecordingScale.vue';
import RecordsOverTime from './RecordsOverTime.vue';

const props = defineProps<{
  /** The place, with the filters. */
  area: OccurrenceFilter;
  /** The picked cell; null in Near me, or with none picked. */
  cell: DeepReadonly<HexGeometry> | null;
}>();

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
    <RecordingScale
      v-if="cell && recording !== null"
      class="border-b border-border"
      :recording="recording"
      :taxon-count="taxonKeys.length"
      :cell-area-km2="ringAreaKm2(cell.ring)"
      :error="error"
      @retry="reload"
      @analyse="showInAnalyse"
    />
    <p v-if="!area.geometry" class="m-4 mb-0 rounded-md bg-surface-2 p-3 text-sm text-muted">
      Pick a cell on the map to see how well recorded it is.
    </p>
    <RecordsOverTime class="border-t border-border" :area="area" />
    <RecordingGroups
      v-if="recording?.groups.length"
      class="border-t border-border"
      title="How well each group is recorded"
      :detail="`${recording.hex.widthKm} km hexagon`"
      :groups="recording.groups"
    />
  </div>
</template>
