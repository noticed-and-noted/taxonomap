<script setup lang="ts">
/** Species with several records in a place up to a year, and none after it. They may still be there: nobody may have looked. */
import { ref } from 'vue';
import { useRowYears } from '~/composables/useRowYears';
import { useStat } from '~/composables/useStat';
import type { OccurrenceFilter } from '~/lib/gbif';
import { speciesNotSince } from '~/lib/stats/speciesLists';
import RowYear from './RowYear.vue';
import StatsSpeciesList from './StatsSpeciesList.vue';
import YearMenu from './YearMenu.vue';

const props = defineProps<{ area: OccurrenceFilter }>();
const year = defineModel<number>('year', { required: true });

const section = ref<HTMLElement>();
const shownKeys = ref<number[]>([]);
const { value, error, isTooLarge, reload } = useStat({
  section,
  inputs: () => JSON.stringify([props.area, year.value]),
  load: (signal) => speciesNotSince(props.area, year.value, signal),
});
const years = useRowYears(
  () => props.area,
  () => shownKeys.value,
);
</script>

<template>
  <div ref="section">
    <StatsSpeciesList
      :title="`Not recorded since ${year}`"
      :species="value"
      :error="error"
      :is-too-large="isTooLarge"
      empty-text="Every species recorded often here before then has been recorded since."
      @retry="reload"
      @shown="shownKeys = $event"
    >
      <template #end><YearMenu v-model="year" /></template>
      <template #detail="{ species }"><RowYear :years="years.get(species.key)" which="last" /></template>
      <template #note
        >Species with five or more records before then. No record since can mean that nobody looked, not that the
        species has gone. Date filters don’t apply here.</template
      >
    </StatsSpeciesList>
  </div>
</template>
