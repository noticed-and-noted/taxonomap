<script setup lang="ts">
/**
 * The map legend for Analyse's Richness tab: the four steps of how well recorded, or fewer to more species with what the
 * hexagons' sizes mean. No numbers, as the maps only estimate them. It also says when there is nothing to draw, or the hexagons picked are too small for the zoom.
 */
import { useStore } from '@nanostores/vue';
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import LegendAction from '~/components/atoms/LegendAction.vue';
import { useRichnessGroup } from '~/composables/useRichnessGroup';
import { STEP_SIZES } from '~/lib/map/hexValueShaders';
import { rampColors } from '~/lib/ramp';
import { RECORDING_STEPS } from '~/lib/richness/steps';
import { HEX_WIDTH_KM, pickedLevel, stepColours } from '~/lib/richness/view';
import { RECORDING_LABELS } from '~/lib/stats/wording';
import { $ramp } from '~/stores/ramp';
import { $richnessColour, $richnessMap, $richnessSize, retryRichness } from '~/stores/richness';

const HEX_PATH = 'M0-10 8.7-5V5L0 10-8.7 5V-5z';
/** A dot that just fits in that hexagon, as the map draws the less well recorded ones. */
const DOT_RADIUS = 8.7;
/** The bar's title, and its words at each end. */
const WORDS = {
  recorded: { title: 'How well recorded', from: 'Not well recorded', to: 'Well recorded' },
  species: { title: 'Species likely', from: 'Fewer', to: 'More' },
} as const;

const { group } = useRichnessGroup(() => true);
const colour = useStore($richnessColour);
const map = useStore($richnessMap);
const size = useStore($richnessSize);

const ramp = ref(rampColors());
const readRamp = () => (ramp.value = rampColors());
let stopRamp: (() => void) | undefined;
onMounted(() => {
  document.addEventListener('themechange', readRamp);
  stopRamp = $ramp.listen(readRamp);
});
onBeforeUnmount(() => {
  document.removeEventListener('themechange', readRamp);
  stopRamp?.();
});

const isBySpecies = computed(() => colour.value === 'species');
const words = computed(() => WORDS[colour.value]);
const colours = computed(() => (isBySpecies.value ? ramp.value : stepColours(ramp.value)));
const subject = computed(() => `${group.value?.title ?? 'All life'}, ${HEX_WIDTH_KM[map.value.level]} km hexagons`);
/** The width picked, in km, while the map is zoomed too far out to draw it. */
const waitingWidth = computed(() => {
  const picked = pickedLevel(size.value);
  return picked && picked > map.value.level ? HEX_WIDTH_KM[picked] : undefined;
});
const isBlank = computed(() => map.value.status === 'empty' || map.value.status === 'failed');
</script>

<template>
  <div class="text-xs" data-testid="richness-legend">
    <div role="img" :aria-label="`${words.title}, ${subject}: from ${words.from} to ${words.to}`">
      <p class="font-medium text-muted">{{ words.title }}</p>
      <p class="mb-1.5 text-subtle">{{ subject }}</p>
      <div class="flex h-2.5 overflow-hidden rounded-sm">
        <span
          v-for="(shade, index) in colours"
          :key="index"
          class="flex-1"
          :style="{ background: isBlank ? 'var(--border)' : shade }"
        ></span>
      </div>
      <div class="mt-1 flex justify-between gap-3 text-subtle">
        <span>{{ words.from }}</span>
        <span>{{ words.to }}</span>
      </div>
    </div>
    <ul v-if="!isBlank" class="mt-2 grid gap-1 text-subtle">
      <li v-if="isBySpecies" class="flex items-center gap-1.5">
        <svg viewBox="-10 -10 20 20" class="size-3.5 shrink-0" aria-hidden="true">
          <circle :fill="colours.at(-1)" :r="DOT_RADIUS * STEP_SIZES[RECORDING_STEPS.notWell]" />
        </svg>
        Smaller is less well recorded
      </li>
      <li class="flex items-center gap-1.5">
        <svg viewBox="-10 -10 20 20" class="size-3.5 shrink-0" aria-hidden="true">
          <circle v-if="isBySpecies" fill="var(--text-subtle)" :r="DOT_RADIUS * STEP_SIZES[RECORDING_STEPS.unknown]" />
          <path v-else fill="var(--text-subtle)" :d="HEX_PATH" />
        </svg>
        {{ RECORDING_LABELS[RECORDING_STEPS.unknown] }}
      </li>
    </ul>
    <!-- Always there, so screen readers hear the notice when it fills in. -->
    <div aria-live="polite">
      <p v-if="map.status === 'empty'" class="mt-2 text-sm">No records of this group in view</p>
      <p v-else-if="map.status === 'failed'" class="mt-2 text-sm">These hexagons could not be loaded</p>
      <p v-else-if="waitingWidth" class="mt-2 text-muted">Zoom in for {{ waitingWidth }} km hexagons</p>
    </div>
    <LegendAction v-if="map.status === 'failed'" @click="retryRichness">Try again</LegendAction>
  </div>
</template>
