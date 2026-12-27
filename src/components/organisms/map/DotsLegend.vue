<script setup lang="ts">
/** The map legend for the dots trial: the records each colour stands for, what the dots cover, and a way to the UK. */
import { useStore } from '@nanostores/vue';
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import LegendAction from '~/components/atoms/LegendAction.vue';
import { compact, MONTHS } from '~/lib/format';
import { dotLabels, dotOpacities, showsEveryPlace } from '~/lib/map/dotScale';
import { rampColors } from '~/lib/ramp';
import { $dotsState, $dotTileZoom, $isUkOutOfView, flyToUk, retryDots } from '~/stores/dots';
import { $ramp } from '~/stores/ramp';

const state = useStore($dotsState);
const isUkOutOfView = useStore($isUkOutOfView);
const dotZoom = useStore($dotTileZoom);
const labels = computed(() => dotLabels(dotZoom.value));
const opacities = computed(() => dotOpacities(dotZoom.value));
const hasFailed = computed(() => state.value.status === 'failed');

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

/** "Oct 2026", from the snapshot's date. */
const snapshotMonth = computed(() => {
  const [year, month] = state.value.index?.snapshot.split('-') ?? [];
  return month ? `${MONTHS[Number(month) - 1]} ${year}` : '';
});
</script>

<template>
  <div class="text-xs" data-testid="dots-legend">
    <div role="img" :aria-label="`Records per dot, from ${labels[0]} to over ${labels.at(-1)}`">
      <p class="mb-1 font-medium text-muted">Records per dot</p>
      <div class="flex h-2.5 overflow-hidden rounded-sm">
        <span
          v-for="(colour, index) in ramp"
          :key="index"
          class="flex-1"
          :style="{ background: hasFailed ? 'var(--border)' : colour, opacity: hasFailed ? 1 : opacities[index] }"
        ></span>
      </div>
      <!-- Each label starts under the colour it is the least of. -->
      <div class="mt-0.5 flex text-subtle tabular-nums" aria-hidden="true">
        <span v-for="label in labels" :key="label" class="flex-1">{{ label }}</span>
      </div>
    </div>
    <p v-if="state.index" class="mt-2 text-subtle tabular-nums">
      UK trial: {{ compact(state.index.records) }} records at {{ compact(state.index.places) }} places,
      {{ snapshotMonth }}
    </p>
    <p v-if="state.index && !showsEveryPlace(dotZoom)" class="mt-1 text-subtle">
      Zoom in for records rounded to 1 km or more
    </p>
    <!-- Always there, so screen readers hear the notice when it fills in. -->
    <div aria-live="polite">
      <p v-if="hasFailed" class="mt-2 text-sm">The dots could not be loaded</p>
      <p v-else-if="isUkOutOfView" class="mt-2 text-sm">Dots cover only the UK</p>
    </div>
    <LegendAction v-if="hasFailed" @click="retryDots">Try again</LegendAction>
    <LegendAction v-else-if="isUkOutOfView" @click="flyToUk">Fly to the UK</LegendAction>
  </div>
</template>
