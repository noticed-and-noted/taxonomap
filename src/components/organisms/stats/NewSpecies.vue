<script setup lang="ts">
/** Species first recorded in a place after a year. Some are newly arrived, and others were there but never noted. */
import { ref } from 'vue';
import { useRowYears } from '~/composables/useRowYears';
import { useStat } from '~/composables/useStat';
import type { OccurrenceFilter } from '~/lib/gbif';
import { speciesNewSince } from '~/lib/stats/speciesLists';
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
  load: (signal) => speciesNewSince(props.area, year.value, signal),
});
const years = useRowYears(
  () => props.area,
  () => shownKeys.value,
);
</script>

<template>
  <div ref="section">
    <StatsSpeciesList
      :title="`New here since ${year}`"
      :species="value"
      :error="error"
      :is-too-large="isTooLarge"
      empty-text="No species with five or more records is new here since then."
      @retry="reload"
      @shown="shownKeys = $event"
    >
      <template #end><YearMenu v-model="year" /></template>
      <template #detail="{ species }"><RowYear :years="years.get(species.key)" which="first" /></template>
      <template #note
        >Species with five or more records, all after that year. Some have just arrived, and others were never noted
        before. Date filters don’t apply here.</template
      >
    </StatsSpeciesList>
  </div>
</template>
