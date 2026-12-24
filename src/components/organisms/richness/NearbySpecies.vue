<script setup lang="ts">
/** Species recorded in the hexagons around the picked one and never in it: what to look for here. */
import { ref } from 'vue';
import { useStat } from '~/composables/useStat';
import { compact } from '~/lib/format';
import type { OccurrenceFilter } from '~/lib/gbif';
import { nearbySpecies } from '~/lib/stats/speciesLists';
import HexSpeciesList from './HexSpeciesList.vue';

const props = defineProps<{
  area: OccurrenceFilter;
  /** The outlines of the hexagons around it, as WKT. */
  around: readonly string[];
}>();

const section = ref<HTMLElement>();
const { value, error, isTooLarge, reload } = useStat({
  section,
  inputs: () => JSON.stringify(props.area),
  load: (signal) => nearbySpecies(props.area, props.around, signal),
});
</script>

<template>
  <div ref="section">
    <HexSpeciesList
      title="Nearby, not recorded here"
      :species="value"
      :error="error"
      :is-too-large="isTooLarge"
      empty-text="Every species recorded often in the hexagons around this one is recorded here too."
      @retry="reload"
    >
      <template #detail="{ species }">{{ compact(species.records) }} records nearby</template>
      <template #note>Species with ten or more records in the hexagons around this one.</template>
    </HexSpeciesList>
  </div>
</template>
