<script setup lang="ts">
/**
 * A small bar chart of one cell's records at each step (months or years), the step on the map in accent, with the
 * first and last steps and the peak written under it.
 */
import { computed } from 'vue';
import { full } from '~/lib/format';

const { values, labels, selected, unit } = defineProps<{
  values: number[];
  labels: string[];
  /** The index of the step on the map. */
  selected: number;
  unit: 'month' | 'year';
}>();

/** Each bar's slot in the chart's own units; bars fill all but the gap. */
const SLOT = 10;
const GAP = 2;
const HEIGHT = 40;
const MIN_SELECTED = 2;

const peakIndex = computed(() => values.indexOf(Math.max(...values)));
const peak = computed(() => values[peakIndex.value] ?? 0);

const bars = computed(() =>
  values.map((value, index) => ({
    x: index * SLOT,
    // The step on the map always shows, as a sliver when it has no records.
    height: Math.max(peak.value ? (value / peak.value) * HEIGHT : 0, index === selected ? MIN_SELECTED : 0),
    isSelected: index === selected,
  })),
);

const summary = computed(
  () => `Records by ${unit}, ${labels[selected]} picked out, most in ${labels[peakIndex.value]}: ${full(peak.value)}`,
);
</script>

<template>
  <div>
    <svg
      :viewBox="`0 0 ${values.length * SLOT - GAP} ${HEIGHT}`"
      preserveAspectRatio="none"
      class="block h-10 w-full"
      role="img"
      :aria-label="summary"
    >
      <rect
        v-for="bar in bars"
        :key="bar.x"
        :x="bar.x"
        :y="HEIGHT - bar.height"
        :width="SLOT - GAP"
        :height="bar.height"
        :fill="bar.isSelected ? 'var(--accent)' : 'var(--ramp-4)'"
      />
    </svg>
    <p class="mt-1 flex justify-between gap-2 text-subtle tabular-nums" aria-hidden="true">
      <span>{{ labels[0] }}</span>
      <span v-if="peak">Peak {{ labels[peakIndex] }} · {{ full(peak) }}</span>
      <span>{{ labels[labels.length - 1] }}</span>
    </p>
  </div>
</template>
