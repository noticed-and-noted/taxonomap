<script setup lang="ts">
/** The richness prototype's legend: what the colours mean and, for richness, what the hexes' sizes mean. */
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { rampColors } from '~/lib/ramp';
import { binLabels, HEX_WIDTH_KM, type Measure } from '~/lib/richness/view';
import type { ShownHexes } from './RichnessMap.vue';

const props = defineProps<{ measure: Measure; shown: ShownHexes }>();

/** Each size a hex is drawn at, as the layer draws it (hexValueShaders.ts). */
const SIZES = [
  { scale: 1, label: 'Well recorded' },
  { scale: 0.78, label: 'Reads low' },
  { scale: 0.55, label: 'Reads very low' },
  { scale: 0.35, label: 'Too few records' },
];

const colours = ref(rampColors());
const labels = computed(() => binLabels(props.measure, props.shown.bins));
const title = computed(() =>
  props.measure === 'coverage'
    ? 'Share of records from species already found'
    : `Estimated bird species per hexagon ${HEX_WIDTH_KM[props.shown.level]} km wide`,
);
const summary = computed(() => `${title.value}, from ${labels.value[0]} to over ${labels.value.at(-1)}`);

const readColours = () => (colours.value = rampColors());
onMounted(() => document.addEventListener('themechange', readColours));
onBeforeUnmount(() => document.removeEventListener('themechange', readColours));
</script>

<template>
  <div>
    <div role="img" :aria-label="summary">
      <p class="mb-1 text-xs font-medium text-muted">{{ title }}</p>
      <div class="flex h-2.5 overflow-hidden rounded-sm">
        <span v-for="colour in colours" :key="colour" class="flex-1" :style="{ background: colour }"></span>
      </div>
      <div class="mt-0.5 flex justify-between text-xs text-subtle tabular-nums">
        <span v-for="label in labels" :key="label">{{ label }}</span>
      </div>
    </div>
    <ul v-if="measure === 'richness'" class="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-xs text-muted">
      <li v-for="size in SIZES" :key="size.label" class="flex items-center gap-1.5">
        <svg viewBox="-10 -10 20 20" class="size-4 shrink-0" aria-hidden="true">
          <path fill="currentColor" :transform="`scale(${size.scale})`" d="M0-10 8.7-5V5L0 10-8.7 5V-5z" />
        </svg>
        {{ size.label }}
      </li>
    </ul>
  </div>
</template>
