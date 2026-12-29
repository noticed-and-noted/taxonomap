<script setup lang="ts">
/** Dots' key: the records each brightness (on paper, each colour) stands for, and how many there are in all. */
import { useStore } from '@nanostores/vue';
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import LegendAction from '~/components/atoms/LegendAction.vue';
import { compact } from '~/lib/format';
import { dotColours, dotOpacities } from '~/lib/map/dotColours';
import { dotLabels, showsEveryPlace } from '~/lib/map/dotScale';
import { legendColours, peakRecords } from '~/lib/map/hdr/lights';
import { formatCount, nice } from '~/lib/ramp';
import { currentTheme } from '~/lib/theme';
import { $mapUnsupported } from '~/stores/map-messages';
import { toggleMapShare } from '~/stores/share';
import { $dotGroup, $dotsState, $dotTileZoom, retryDots } from '~/stores/dots';

/** Enough colours for the light's bar to look continuous. */
const LIGHT_COLOURS = 32;

const state = useStore($dotsState);
const tileZoom = useStore($dotTileZoom);
const group = useStore($dotGroup);
const mapUnsupported = useStore($mapUnsupported);
const theme = ref(currentTheme());
const readTheme = () => (theme.value = currentTheme());
onMounted(() => document.addEventListener('themechange', readTheme));
onBeforeUnmount(() => document.removeEventListener('themechange', readTheme));

const isLight = computed(() => theme.value === 'light');
const set = computed(() => ({
  name: state.value.name,
  share: state.value.totals?.share ?? 1,
  tileZoom: tileZoom.value,
}));
const hasFailed = computed(() => state.value.status === 'failed');
const isEveryPlace = computed(() => showsEveryPlace(tileZoom.value));

/** Paper names each colour's least; light runs together, so only its ends and middle are named. */
const labels = computed(() => {
  if (isLight.value) return dotLabels(tileZoom.value, set.value.share);
  const peak = peakRecords(tileZoom.value, set.value.share);
  return [formatCount(1), formatCount(nice(Math.sqrt(peak))), `${formatCount(peak)} or more`];
});
const gradient = computed(() => `linear-gradient(to right, ${legendColours(set.value, LIGHT_COLOURS).join(', ')})`);
const steps = computed(() => {
  const opacities = dotOpacities(tileZoom.value);
  return isLight.value
    ? dotColours(set.value, tileZoom.value).map((colour, index) => ({ colour, opacity: opacities[index]! }))
    : [];
});
</script>

<template>
  <div class="text-xs" data-testid="dots-legend">
    <div v-if="!hasFailed" role="img" :aria-label="`Records per dot, from ${labels[0]} to ${labels.at(-1)}`">
      <p class="mb-1 font-medium text-muted">Records per dot</p>
      <div v-if="isLight" class="flex h-2.5 overflow-hidden rounded-sm">
        <span
          v-for="({ colour, opacity }, index) in steps"
          :key="index"
          class="flex-1"
          :style="{ background: colour, opacity }"
        ></span>
      </div>
      <div v-else class="h-2.5 rounded-sm" :style="{ background: gradient }"></div>
      <!-- On paper each label starts under the colour it is the least of. -->
      <div class="mt-0.5 flex text-subtle tabular-nums" :class="{ 'justify-between': !isLight }" aria-hidden="true">
        <span v-for="label in labels" :key="label" :class="{ 'flex-1': isLight }">{{ label }}</span>
      </div>
    </div>
    <template v-if="state.totals">
      <p class="mt-2 text-muted tabular-nums">
        {{ compact(state.totals.records) }} records at {{ compact(state.totals.places) }} places
      </p>
      <p v-if="group" class="mt-1 text-subtle">{{ group.label }} only</p>
      <p class="mt-1 text-subtle">
        {{ isEveryPlace ? 'One dot for each place' : 'Some records are rounded to 1 km or more. Zoom in to see them.' }}
      </p>
    </template>
    <!-- Always there, so screen readers hear the notice when it fills in. -->
    <div aria-live="polite">
      <p v-if="hasFailed" class="text-sm">The dots could not be loaded</p>
    </div>
    <LegendAction v-if="hasFailed" @click="retryDots">Try again</LegendAction>
    <LegendAction v-else-if="!mapUnsupported" aria-haspopup="dialog" @click="toggleMapShare">
      Share this view
    </LegendAction>
  </div>
</template>
