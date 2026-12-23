<script setup lang="ts">
/** What an area holds: its records by year and month, the groups they are of and the datasets they come from. */
import ListSection from '~/components/atoms/ListSection.vue';
import SkeletonBlock from '~/components/atoms/SkeletonBlock.vue';
import EmptyState from '~/components/molecules/EmptyState.vue';
import PlotChart from '~/components/molecules/PlotChart.vue';
import AboutBars from '~/components/organisms/about/AboutBars.vue';
import type { AreaSummary } from '~/lib/areas/data';
import AreaMonths from './AreaMonths.vue';

defineProps<{
  /** Null while it loads. */
  summary: AreaSummary | null;
}>();
</script>

<template>
  <div v-if="!summary" class="flex flex-col gap-5 p-4">
    <SkeletonBlock height="10rem" label="Loading the area’s records" />
    <SkeletonBlock height="6rem" aria-hidden="true" />
    <SkeletonBlock height="8rem" aria-hidden="true" />
  </div>
  <EmptyState
    v-else-if="!summary.records"
    class="m-4"
    icon="search"
    title="No records in this area"
    detail="Draw a larger area, or remove a filter."
  />
  <div v-else class="flex flex-col gap-5 p-4">
    <!-- The chart draws once, so another area or filter needs a new one. -->
    <PlotChart :key="JSON.stringify(summary.years)" kind="years" title="Records by year" :years="summary.years" />
    <AreaMonths :months="summary.months" />
    <section v-if="summary.groups.length" aria-label="Most recorded groups">
      <ListSection title="Most recorded groups" detail="Records" heading-tag="h3" />
      <AboutBars :bars="summary.groups" />
    </section>
    <section v-if="summary.datasets.length" aria-label="Largest datasets">
      <ListSection title="Largest datasets" detail="Records" heading-tag="h3" />
      <AboutBars :bars="summary.datasets" />
    </section>
  </div>
</template>
