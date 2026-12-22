<script setup lang="ts">
/** About's Stats tab: the records by year and month, and the datasets that hold the most. */
import { computed } from 'vue';
import ListSection from '~/components/atoms/ListSection.vue';
import CellSparkline from '~/components/molecules/CellSparkline.vue';
import PlotChart from '~/components/molecules/PlotChart.vue';
import { MONTHS } from '~/lib/format';
import { busiestMonth } from '~/lib/species/about';
import { speciesCharts } from '~/lib/species/charts';
import type { SpeciesData } from '~/lib/species/data';
import AboutBars from './AboutBars.vue';

const props = defineProps<{ data: SpeciesData }>();

const busiest = computed(() => busiestMonth(props.data.months));
const datasets = computed(() => speciesCharts(props.data).datasets);
const monthLabels = [...MONTHS];
</script>

<template>
  <div class="px-2 pb-4">
    <PlotChart class="px-2 pt-4" kind="years" title="Records per year" :years="data.years" />
    <template v-if="busiest">
      <ListSection class="mt-2" title="Records by month" heading-tag="h3" />
      <CellSparkline
        class="px-2 text-xs"
        :values="data.months"
        :labels="monthLabels"
        :selected="busiest.month"
        unit="month"
      />
    </template>
    <template v-if="datasets.length">
      <ListSection class="mt-2" title="Top datasets" detail="on GBIF" heading-tag="h3" />
      <AboutBars :bars="datasets" />
    </template>
  </div>
</template>
