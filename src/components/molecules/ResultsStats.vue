<script setup lang="ts">
/** The results panel's stats strip: how many records and species, and how recent the newest record is. */
import { computed } from 'vue';
import TrendTicker from '~/components/atoms/TrendTicker.vue';
import type { RecentActivity } from '~/composables/useHexSummary';
import { capitalise, compact, timeAgo } from '~/lib/format';
import { recordDate, recordShortDate } from '~/lib/record-fields';
import StatsStrip, { type StatCell } from './StatsStrip.vue';

const props = defineProps<{
  /** Records matched, or null while counting. */
  count: number | null;
  /** Distinct species (GBIF's estimate), or null while counting. */
  speciesTotal: number | null;
  /** The newest record and the last year's trend: undefined while they load. */
  recent: RecentActivity | undefined;
}>();

const thisYear = new Date().getFullYear();

/** When the newest record was made, or a dash when it has no date. */
const latest = computed(() => {
  if (props.recent === undefined) return null;
  const newestDate = props.recent.newest && recordDate(props.recent.newest);
  return newestDate ? capitalise(timeAgo(newestDate)) : '–';
});

const cells = computed((): StatCell[] => [
  { label: 'Records', value: props.count === null ? null : compact(props.count), loadingLabel: 'Counting records' },
  {
    label: 'Species',
    value: props.speciesTotal === null ? null : compact(props.speciesTotal),
    loadingLabel: 'Counting species',
  },
  { label: 'Latest', labelMore: ' record', value: latest.value, loadingLabel: 'Finding the latest record' },
]);
</script>

<template>
  <StatsStrip :cells="cells">
    <template #extra-0><TrendTicker :change="recent?.trend?.records" /></template>
    <template #extra-1><TrendTicker :change="recent?.trend?.species" /></template>
    <template v-if="recent?.newest" #extra-2>{{ recordShortDate(recent.newest, thisYear) }}</template>
  </StatsStrip>
</template>
