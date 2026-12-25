<script setup lang="ts">
/** Bars for each year's records. A click compares that year; ones that can't be compared only say their number. */
import { computed } from 'vue';
import { full } from '~/lib/format';

const props = defineProps<{
  years: readonly { year: number; records: number }[];
  /** The first and last years that can be picked. */
  range: readonly [first: number, last: number];
}>();
const selected = defineModel<number>({ required: true });

const PERCENT = 100;
const most = computed(() => Math.max(1, ...props.years.map(({ records }) => records)));
const canPick = (year: number) => year >= props.range[0] && year <= props.range[1];
</script>

<template>
  <div class="flex h-22.5 items-end gap-0.5" role="group" aria-label="Records by year">
    <button
      v-for="{ year, records } in years"
      :key="year"
      type="button"
      class="year-bar"
      :disabled="!canPick(year)"
      :aria-pressed="year === selected"
      :aria-label="`${year}: ${full(records)} records`"
      :title="`${year}: ${full(records)} records`"
      @click="selected = year"
    >
      <span :style="{ height: `${(records / most) * PERCENT}%` }"></span>
    </button>
  </div>
</template>

<style scoped>
.year-bar {
  display: flex;
  flex: 1;
  align-items: flex-end;
  min-width: 0;
  height: 100%;
}
.year-bar span {
  display: block;
  width: 100%;
  min-height: 1px;
  border-radius: 1px 1px 0 0;
  background: var(--ramp-4);
}
.year-bar[aria-pressed='true'] span {
  background: var(--accent);
}
.year-bar:hover:not(:disabled) {
  background: var(--surface-2);
}
</style>
