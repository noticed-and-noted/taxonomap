<script setup lang="ts">
/** Species recorded in the six cells around the picked one and never in it: what to look for here. */
import { ref, type DeepReadonly } from 'vue';
import { useStat } from '~/composables/useStat';
import { compact } from '~/lib/format';
import type { OccurrenceFilter } from '~/lib/gbif';
import { nearbySpecies } from '~/lib/stats/speciesLists';
import type { HexGeometry } from '~/stores/map-messages';
import StatsSpeciesList from './StatsSpeciesList.vue';

const props = defineProps<{ area: OccurrenceFilter; cell: DeepReadonly<HexGeometry> }>();

const section = ref<HTMLElement>();
const { value, error, isTooLarge, reload } = useStat({
  section,
  inputs: () => JSON.stringify(props.area),
  load: (signal) => nearbySpecies(props.area, props.cell.ring, signal),
});
</script>

<template>
  <div ref="section">
    <StatsSpeciesList
      title="Nearby, not recorded here"
      :species="value"
      :error="error"
      :is-too-large="isTooLarge"
      empty-text="Every species recorded often in the cells around this one is recorded here too."
      @retry="reload"
    >
      <template #detail="{ species }">{{ compact(species.records) }} records nearby</template>
      <template #note>Species with ten or more records in the six cells around this one.</template>
    </StatsSpeciesList>
  </div>
</template>
