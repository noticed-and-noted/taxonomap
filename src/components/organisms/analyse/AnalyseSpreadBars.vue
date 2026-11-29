<script setup lang="ts">
/**
 * Spread's bars, one a year: the year's new cells above those before, or the heat map's records. A click or a drag
 * along them picks the year; the years after it fade. First, middle and last years beneath.
 */
import { useStore } from '@nanostores/vue';
import { computed, ref } from 'vue';
import { useSpreadMeasure } from '~/composables/useSpreadMeasure';
import { full } from '~/lib/format';
import { $analyseYear } from '~/stores/analyse';
import { $spreadRange, $spreadYear } from '~/stores/spread';

/** Most bars that keep a 2px gap, and a 1px one. */
const FULL_GAP_BARS = 40;
const THIN_GAP_BARS = 100;

/** `barMaxPx`: the tallest bar's height, which sets the chart's. */
const props = defineProps<{ barMaxPx: number }>();

const year = useStore($spreadYear);
const range = useStore($spreadRange);
const { spreadBars, measure, valueText, heatKey } = useSpreadMeasure();

/** Each bar's parts in px, to scale with the tallest: the year's new cells (`fresh`) on the rest. */
const bars = computed(() => {
  const entries = spreadBars.value?.bars ?? [];
  const peak = Math.max(Number.MIN_VALUE, ...entries.map((entry) => entry.value));
  /** A part's height, at least 2px when it has anything, so a small year still shows. */
  const heightOf = (value: number) => Math.max(value ? 2 : 0, Math.round((value / peak) * props.barMaxPx));
  return entries.map((entry) => ({
    year: entry.year,
    freshHeight: heightOf(entry.fresh),
    restHeight: heightOf(entry.value - entry.fresh),
    label: `${entry.year}, ${valueText(entry.value)}${entry.fresh ? `, ${full(entry.fresh)} new` : ''}`,
  }));
});

/**
 * The gap between bars: 2px for a few decades, 1px for more, none past a century, so a long range (back to the
 * 1800s) keeps its bars instead of spending the chart's width on gaps.
 */
const barGap = computed(() => {
  const count = bars.value.length;
  if (count <= FULL_GAP_BARS) return 2;
  return count <= THIN_GAP_BARS ? 1 : 0;
});

const axis = computed(() => {
  const [first, last] = range.value;
  return [first, Math.round((first + last) / 2), last];
});

const setYear = (value: number) => $analyseYear.set(value);

/** The bars, for working out which year a drag is over. */
const barGroup = ref<HTMLElement>();
const isDragging = ref(false);

/** The year of the bar under a pointer's x position, the end bars for anywhere past them. */
function yearAt(clientX: number): number {
  const box = barGroup.value!.getBoundingClientRect();
  const count = bars.value.length;
  const index = Math.min(count - 1, Math.max(0, Math.floor(((clientX - box.left) / box.width) * count)));
  return range.value[0] + index;
}

/** Pressing on the bars picks the year under the pointer, and keeps picking as it drags along them. */
function startDrag(event: PointerEvent) {
  if (event.button !== 0) return;
  isDragging.value = true;
  barGroup.value!.setPointerCapture(event.pointerId);
  setYear(yearAt(event.clientX));
}

/** Picks the year under a dragging pointer. */
function drag(event: PointerEvent) {
  if (isDragging.value) setYear(yearAt(event.clientX));
}

const endDrag = () => (isDragging.value = false);
</script>

<template>
  <div>
    <div
      ref="barGroup"
      role="group"
      :aria-label="measure === 'cells' ? 'Cells recorded, by year' : `${heatKey}, by year`"
      class="bar-group grid cursor-ew-resize items-end"
      :style="{
        height: `${barMaxPx}px`,
        gridTemplateColumns: `repeat(${bars.length}, minmax(0, 1fr))`,
        columnGap: `${barGap}px`,
      }"
      @pointerdown="startDrag"
      @pointermove="drag"
      @pointerup="endDrag"
      @pointercancel="endDrag"
    >
      <button
        v-for="bar in bars"
        :key="bar.year"
        type="button"
        class="year-bar flex h-full flex-col justify-end"
        :class="{ 'opacity-35': bar.year > year }"
        :aria-label="bar.label"
        :aria-pressed="bar.year === year"
        @click="setYear(bar.year)"
      >
        <!-- One box round both parts, so the picked year's outline covers the whole bar. -->
        <span
          class="flex flex-col overflow-hidden rounded-t-[2px]"
          :class="{ 'outline-2 outline-offset-1 outline-accent': bar.year === year }"
        >
          <span class="block bg-[var(--spread-new)]" :style="{ height: `${bar.freshHeight}px` }" />
          <span
            class="block"
            :class="measure === 'cells' ? 'bg-[var(--ramp-2)]' : 'bg-[var(--ramp-4)]'"
            :style="{ height: `${bar.restHeight}px` }"
          />
        </span>
      </button>
    </div>
    <div class="mt-1 flex justify-between text-[0.6875rem] text-subtle tabular-nums" aria-hidden="true">
      <span v-for="label in axis" :key="label">{{ label }}</span>
    </div>
  </div>
</template>

<style scoped>
/* A sideways drag picks years; an up and down one still scrolls the panel. */
.bar-group {
  touch-action: pan-y;
}
.year-bar:focus-visible {
  outline: 2px solid var(--focus);
  outline-offset: 2px;
}
</style>
