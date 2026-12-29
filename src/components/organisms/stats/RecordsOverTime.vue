<script setup lang="ts">
/** A place's records by year and by month: when people looked, more than when wildlife was there. */
import { ref } from 'vue';
import SkeletonBlock from '~/components/atoms/SkeletonBlock.vue';
import InlineAlert from '~/components/molecules/InlineAlert.vue';
import MonthBars from '~/components/molecules/MonthBars.vue';
import PlotChart from '~/components/molecules/PlotChart.vue';
import { useStat } from '~/composables/useStat';
import type { OccurrenceFilter } from '~/lib/gbif';
import { recordsOverTime } from '~/lib/stats/recordsOverTime';

const props = defineProps<{ area: OccurrenceFilter }>();

const section = ref<HTMLElement>();
const { value, error, reload } = useStat({
  section,
  inputs: () => JSON.stringify(props.area),
  load: (signal) => recordsOverTime(props.area, signal),
});
</script>

<template>
  <section ref="section" class="flex flex-col gap-5 px-4 py-4" aria-label="Records over time">
    <InlineAlert v-if="error" :kind="error" @retry="reload">These charts could not be loaded.</InlineAlert>
    <SkeletonBlock v-else-if="!value" height="13rem" label="Loading charts" />
    <template v-else>
      <PlotChart :key="JSON.stringify(area)" kind="years" title="Records by year" :years="value.years" />
      <MonthBars :months="value.months" />
    </template>
  </section>
</template>
