<script setup lang="ts">
/** Migration's 12 month bars, the picked month in accent, each a button that picks its month; letters beneath. */
import { useStore } from '@nanostores/vue';
import { computed } from 'vue';
import { useMigrationMeasure } from '~/composables/useMigrationMeasure';
import { MONTH_NAMES } from '~/lib/format';
import { $analyseMonth } from '~/stores/analyse';

/** Every bar keeps a sliver so a month with no records still shows. */
const BAR_MIN_PX = 3;

/** `barMaxPx`: the tallest bar's height, which sets the chart's. */
const props = defineProps<{ barMaxPx: number }>();

const month = useStore($analyseMonth);
const { values, valueText, chartLabel } = useMigrationMeasure();

const bars = computed(() => {
  const peak = Math.max(Number.MIN_VALUE, ...values.value);
  return values.value.map((value, index) => ({
    month: index + 1,
    height: BAR_MIN_PX + Math.round((value / peak) * props.barMaxPx),
    label: `${MONTH_NAMES[index]}, ${valueText(value)}`,
  }));
});
</script>

<template>
  <div>
    <div
      role="group"
      :aria-label="chartLabel"
      class="grid grid-cols-12 items-end gap-1"
      :style="{ height: `${barMaxPx + BAR_MIN_PX}px` }"
    >
      <button
        v-for="bar in bars"
        :key="bar.month"
        type="button"
        class="month-bar flex h-full items-end"
        :aria-label="bar.label"
        :aria-pressed="bar.month === month"
        @click="$analyseMonth.set(bar.month)"
      >
        <span
          class="block w-full rounded-t-[3px]"
          :class="bar.month === month ? 'bg-accent' : 'bg-[var(--ramp-4)]'"
          :style="{ height: `${bar.height}px` }"
        />
      </button>
    </div>
    <div class="mt-1 grid grid-cols-12 gap-1 text-center text-[0.6875rem]" aria-hidden="true">
      <span v-for="bar in bars" :key="bar.month" :class="bar.month === month ? 'text-accent' : 'text-subtle'">
        {{ MONTH_NAMES[bar.month - 1]![0] }}
      </span>
    </div>
  </div>
</template>

<style scoped>
.month-bar:focus-visible {
  outline: 2px solid var(--focus);
  outline-offset: 2px;
}
</style>
