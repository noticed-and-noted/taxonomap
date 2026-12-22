<script setup lang="ts">
/**
 * A small bar chart of one cell's records at each step (months or years), the step on the map in accent, with the
 * first and last steps and the peak written under it.
 */
import { computed, ref, watch } from 'vue';
import { compact } from '~/lib/format';

const {
  values,
  labels,
  selected,
  unit,
  isPickable = false,
} = defineProps<{
  values: number[];
  labels: string[];
  /** The index of the step on the map. */
  selected: number;
  unit: 'month' | 'year';
  /** Whether clicking a bar picks its step; off where there is no step on the map to move. */
  isPickable?: boolean;
}>();

const emit = defineEmits<{ pick: [index: number] }>();

/** Each bar's slot in the chart's own units; bars fill all but the gap. */
const SLOT = 10;
const GAP = 2;
const HEIGHT = 40;
const MIN_SELECTED = 2;
/** The other bars fade to this while one is hovered, so the one being read stands out. */
const DIMMED_OPACITY = 0.45;

/** The bar just clicked, shown as picked at once rather than when the new step's numbers arrive. */
const pickedIndex = ref<number | null>(null);
const selectedIndex = computed(() => pickedIndex.value ?? selected);
watch(
  () => selected,
  () => (pickedIndex.value = null),
);

/** Picks the clicked bar's step, marking it straight away. */
function pickBar(event: MouseEvent) {
  pickedIndex.value = barAt(event);
  emit('pick', pickedIndex.value);
}

const peakIndex = computed(() => values.indexOf(Math.max(...values)));
const peak = computed(() => values[peakIndex.value] ?? 0);

const bars = computed(() =>
  values.map((value, index) => ({
    x: index * SLOT,
    // The step on the map always shows, as a sliver when it has no records.
    height: Math.max(peak.value ? (value / peak.value) * HEIGHT : 0, index === selectedIndex.value ? MIN_SELECTED : 0),
    isSelected: index === selectedIndex.value,
  })),
);

/** The bar under the pointer, whose count takes the peak's place below the chart; null when none is. */
const hoveredIndex = ref<number | null>(null);

/** The bar under the pointer, from how far across the chart it is, gaps included, so there are no dead spots. */
function barAt(event: MouseEvent): number {
  const chart = (event.currentTarget as SVGSVGElement).getBoundingClientRect();
  const across = (event.clientX - chart.left) / chart.width;
  return Math.min(values.length - 1, Math.max(0, Math.floor(across * values.length)));
}

const summary = computed(
  () =>
    `Records by ${unit}, ${labels[selectedIndex.value]} picked out, most in ${labels[peakIndex.value]}: ${compact(peak.value)}`,
);
</script>

<template>
  <div>
    <svg
      :viewBox="`0 0 ${values.length * SLOT - GAP} ${HEIGHT}`"
      preserveAspectRatio="none"
      class="block h-10 w-full"
      :class="{ 'cursor-pointer': isPickable }"
      role="img"
      :aria-label="summary"
      @pointermove="hoveredIndex = barAt($event)"
      @pointerleave="hoveredIndex = null"
      @click="isPickable && pickBar($event)"
    >
      <rect
        v-for="(bar, index) in bars"
        :key="bar.x"
        :x="bar.x"
        :y="HEIGHT - bar.height"
        :width="SLOT - GAP"
        :height="bar.height"
        :fill="bar.isSelected ? 'var(--accent)' : 'var(--ramp-4)'"
        :opacity="hoveredIndex === null || hoveredIndex === index ? 1 : DIMMED_OPACITY"
      />
    </svg>
    <p class="mt-1 flex justify-between gap-2 text-subtle tabular-nums" aria-hidden="true">
      <span>{{ labels[0] }}</span>
      <span v-if="hoveredIndex !== null">{{ labels[hoveredIndex] }} · {{ compact(values[hoveredIndex] ?? 0) }}</span>
      <span v-else-if="peak">Peak {{ labels[peakIndex] }} · {{ compact(peak) }}</span>
      <span>{{ labels[labels.length - 1] }}</span>
    </p>
  </div>
</template>
