<script setup lang="ts">
/**
 * The map legend for the dots trial: the records each colour stands for, and what the dots are made from. In the HDR mode
 * the colours run into each other, with no steps to label but the ends and the middle.
 */
import { useStore } from '@nanostores/vue';
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import LegendAction from '~/components/atoms/LegendAction.vue';
import { compact, MONTHS } from '~/lib/format';
import { dotLabels, dotOpacities, showsEveryPlace } from '~/lib/map/dotScale';
import { legendColours, peakRecords } from '~/lib/map/hdr/lights';
import { formatCount, nice, rampColors } from '~/lib/ramp';
import { $dotsState, $dotTileZoom, retryDots } from '~/stores/dots';
import { $hdrDraws } from '~/stores/hdr';
import { $hdrLook } from '~/stores/hdr-look';
import { $ramp } from '~/stores/ramp';

const HDR_COLOURS = 32;

const state = useStore($dotsState);
const dotZoom = useStore($dotTileZoom);
const share = computed(() => state.value.totals?.share ?? 1);
const isHdr = useStore($hdrDraws);
const look = useStore($hdrLook);

const labels = computed(() => {
  if (!isHdr.value) return dotLabels(dotZoom.value, share.value);
  const peak = peakRecords(dotZoom.value, share.value);
  return [1, nice(Math.sqrt(peak)), peak].map(formatCount);
});
const opacities = computed(() => dotOpacities(dotZoom.value));
const hasFailed = computed(() => state.value.status === 'failed');

const ramp = ref(rampColors());
const readRamp = () => (ramp.value = rampColors());
/** The HDR mode's colours, run together. */
const gradient = computed(() => {
  const { name } = state.value;
  const options = { look: look.value, name, tileZoom: dotZoom.value, share: share.value, ramp: ramp.value };
  return `linear-gradient(to right, ${legendColours(options, HDR_COLOURS).join(', ')})`;
});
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
  const [year, month] = state.value.totals?.snapshot.split('-') ?? [];
  return month ? `${MONTHS[Number(month) - 1]} ${year}` : '';
});
</script>

<template>
  <div class="text-xs" data-testid="dots-legend">
    <div role="img" :aria-label="`Records per dot, from ${labels[0]} to over ${labels.at(-1)}`">
      <p class="mb-1 font-medium text-muted">Records per dot</p>
      <div v-if="isHdr && !hasFailed" class="h-2.5 rounded-sm" :style="{ background: gradient }"></div>
      <div v-else class="flex h-2.5 overflow-hidden rounded-sm">
        <span
          v-for="(colour, index) in ramp"
          :key="index"
          class="flex-1"
          :style="{ background: hasFailed ? 'var(--border)' : colour, opacity: hasFailed ? 1 : opacities[index] }"
        ></span>
      </div>
      <!-- Each label starts under the colour it is the least of; in the HDR mode, they are the ends and the middle. -->
      <div class="mt-0.5 flex text-subtle tabular-nums" aria-hidden="true">
        <span
          v-for="label in labels"
          :key="label"
          :class="isHdr ? 'flex-1 text-center first:text-left last:text-right' : 'flex-1'"
          >{{ label }}</span
        >
      </div>
    </div>
    <p v-if="state.totals" class="mt-2 text-subtle tabular-nums">
      {{ compact(state.totals.records) }} records at {{ compact(state.totals.places) }} places,
      {{ snapshotMonth }}
    </p>
    <p v-if="state.totals && !showsEveryPlace(dotZoom)" class="mt-1 text-subtle">
      Zoom in for records rounded to 1 km or more
    </p>
    <!-- Always there, so screen readers hear the notice when it fills in. -->
    <div aria-live="polite">
      <p v-if="hasFailed" class="mt-2 text-sm">The dots could not be loaded</p>
    </div>
    <LegendAction v-if="hasFailed" @click="retryDots">Try again</LegendAction>
  </div>
</template>
