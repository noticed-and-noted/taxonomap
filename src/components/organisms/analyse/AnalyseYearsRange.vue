<script setup lang="ts">
/**
 * Analyse's years, in its Settings: the range as words, the species' mapped records each year as bars (as the When
 * filter has), a two-handle slider along their foot (a handle dragged past the other swaps with it). A press or drag on the chart moves the nearer
 * handle, as the When filter does. It is Analyse's own range, apart from the When filter, from 1900 to this year.
 */
import { useStore } from '@nanostores/vue';
import { computed, ref, watch } from 'vue';
import ChartTip from '~/components/atoms/ChartTip.vue';
import { useLatestLoad } from '~/composables/useLatestLoad';
import { mappedRecordsByYear } from '~/lib/analyse/years';
import { compact } from '~/lib/format';
import {
  $analyseYears,
  ANALYSE_EARLIEST_YEAR,
  ANALYSE_FIRST_YEAR,
  ANALYSE_MAX_YEARS,
  analyseLastYear,
  clampYears,
} from '~/stores/analyse';
import { $analyseFilter } from '~/stores/map-filter';

const LAST_YEAR = analyseLastYear();
/** Where the slider starts. */
const MIN_YEAR = ANALYSE_EARLIEST_YEAR;
/** The chart's drawing units: one per year across, its height up. */
const CHART_HEIGHT = 48;

/** Which of the two handles: the first input or the second, whichever end of the range it is on. */
type HandleIndex = 0 | 1;

const years = useStore($analyseYears);
const span = LAST_YEAR - MIN_YEAR;

/**
 * The two handles' years as shown, in either order, so a handle dragged past the other swaps places with it. They
 * follow a drag as it goes, and the range is stored when the drag ends.
 */
const handles = ref<[number, number]>([years.value?.[0] ?? ANALYSE_FIRST_YEAR, years.value?.[1] ?? LAST_YEAR]);
watch(years, (stored) => {
  handles.value = [stored?.[0] ?? ANALYSE_FIRST_YEAR, stored?.[1] ?? LAST_YEAR];
});
const low = computed(() => Math.min(...handles.value));
const high = computed(() => Math.max(...handles.value));

const analyseFilter = useStore($analyseFilter);
/** The species' mapped records each year, for the bars; empty until loaded. */
const counts = ref(new Map<number, number>());
const { run } = useLatestLoad();
watch(
  // Its own years don't change how many records each year holds.
  () => {
    const { year: _years, ...rest } = analyseFilter.value ?? {};
    return analyseFilter.value ? JSON.stringify(rest) : '';
  },
  () => {
    counts.value = new Map();
    const current = analyseFilter.value;
    if (!current) return;
    void run(async (signal) => {
      const found = await mappedRecordsByYear(current, signal);
      if (!signal.aborted) counts.value = found;
    });
  },
  { immediate: true },
);

/** One bar per year from 1900, on a square-root scale (as the When filter) so early decades still show. */
const bars = computed(() => {
  const yearList = Array.from({ length: span + 1 }, (_unused, index) => MIN_YEAR + index);
  const peak = Math.max(1, ...yearList.map((year) => counts.value.get(year) ?? 0));
  return yearList.map((year, index) => {
    const count = counts.value.get(year) ?? 0;
    return {
      year,
      count,
      x: index,
      height: count ? Math.max(1, Math.sqrt(count / peak) * (CHART_HEIGHT - 2)) : 0,
      isIncluded: year >= low.value && year <= high.value,
    };
  });
});

/** The year under the pointer, for its tip. */
const hover = ref<{ x: number; y: number; year: number; count: number } | null>(null);

/** Shows the hovered year's records. */
function onHover(event: PointerEvent) {
  if (!counts.value.size) return;
  const bar = bars.value[yearAt(event) - MIN_YEAR]!;
  const box = chart.value!.getBoundingClientRect();
  hover.value = {
    x: box.left + ((bar.x + 0.5) / (span + 1)) * box.width,
    y: box.top,
    year: bar.year,
    count: bar.count,
  };
}

// Touch fires pointerleave as the finger lifts; keep the tapped year's tip until ChartTip dismisses it.
const onLeave = (event: PointerEvent) => event.pointerType !== 'touch' && (hover.value = null);

/** Where each part of the range sits along the track, as a percentage. */
const percentOf = (year: number) => ((year - MIN_YEAR) * 100) / span;

const trackStyle = computed(() => ({
  left: `${percentOf(low.value)}%`,
  width: `${percentOf(high.value) - percentOf(low.value)}%`,
}));
/** A range longer than the default's: say how far it can go, as moving one handle past that pulls the other. */
const isLongRange = computed(() => high.value - low.value + 1 > LAST_YEAR - ANALYSE_FIRST_YEAR + 1);

/** Stores the range shown (null when it is the default, so it stays out of the URL). */
const commit = () => $analyseYears.set(clampYears(low.value, high.value));

/** Moves one handle to a year, pulling the other along so the range stays within the longest span. */
function moveHandle(handle: HandleIndex, year: number) {
  const reach = ANALYSE_MAX_YEARS - 1;
  const other = handles.value[1 - handle]!;
  const pulled = Math.min(Math.max(other, year - reach), year + reach);
  handles.value = handle === 0 ? [year, pulled] : [pulled, year];
}

const onHandleInput = (handle: HandleIndex, event: Event) =>
  moveHandle(handle, Number((event.target as HTMLInputElement).value));

/** A handle's label follows which end of the range it is on now. */
function handleLabel(handle: HandleIndex): string {
  const isFirst = handles.value[handle] < handles.value[1 - handle]! || (handle === 0 && low.value === high.value);
  return isFirst ? 'First year included' : 'Last year included';
}

const chart = ref<HTMLElement>();
/** The handle a press on the chart took, while it drags; null otherwise. */
const draggedHandle = ref<HandleIndex | null>(null);

/** The year of the bar under a pointer, the end years for anywhere past them. */
function yearAt(event: PointerEvent): number {
  const box = chart.value!.getBoundingClientRect();
  const index = Math.floor(((event.clientX - box.left) / box.width) * (span + 1));
  return MIN_YEAR + Math.min(span, Math.max(0, index));
}

/** A press on the chart takes the nearer handle to the year pressed, as the When filter does, and drags it. */
function startDrag(event: PointerEvent) {
  if (event.button !== 0) return;
  const year = yearAt(event);
  const [first, second] = handles.value;
  draggedHandle.value = Math.abs(year - first) <= Math.abs(year - second) ? 0 : 1;
  chart.value!.setPointerCapture(event.pointerId);
  moveHandle(draggedHandle.value, year);
}

/** Drags the handle along the chart, or shows the hovered year's records. */
function onChartMove(event: PointerEvent) {
  if (draggedHandle.value !== null) moveHandle(draggedHandle.value, yearAt(event));
  onHover(event);
}

/** Lets go of the handle and stores the range. */
function endDrag() {
  if (draggedHandle.value === null) return;
  draggedHandle.value = null;
  commit();
}
</script>

<template>
  <div class="flex flex-col gap-2.5">
    <div class="flex items-center justify-between">
      <span class="font-medium">Years</span>
      <span class="font-medium tabular-nums" aria-live="polite">{{ low }} to {{ high }}</span>
    </div>
    <!-- The chart and track span the thumbs' centres, 9px in from each end (half the 18px thumb). -->
    <div
      ref="chart"
      class="chart relative mx-[9px] cursor-pointer"
      @pointerdown="startDrag"
      @pointermove="onChartMove"
      @pointerup="endDrag"
      @pointercancel="endDrag"
      @pointerleave="onLeave"
    >
      <svg
        :viewBox="`0 0 ${span + 1} ${CHART_HEIGHT}`"
        preserveAspectRatio="none"
        class="block h-12 w-full"
        role="img"
        :aria-label="`Mapped records per year, ${MIN_YEAR} to ${LAST_YEAR}`"
      >
        <rect
          v-for="bar in bars"
          :key="bar.year"
          :x="bar.x"
          :y="CHART_HEIGHT - bar.height"
          width="0.9"
          :height="bar.height"
          :fill="bar.isIncluded ? 'var(--accent)' : 'var(--border-strong)'"
          :fill-opacity="bar.isIncluded ? 0.9 : 0.6"
        />
      </svg>
      <ChartTip
        v-if="hover && draggedHandle === null"
        :x="hover.x"
        :y="hover.y"
        class="whitespace-nowrap"
        @dismiss="hover = null"
      >
        <span class="font-medium text-text">{{ hover.year }}</span>
        <span class="text-subtle"> · {{ compact(hover.count) }} mapped records</span>
      </ChartTip>
    </div>
    <div class="dual-range relative -mt-3 h-[22px]">
      <span class="absolute inset-x-[9px] top-[9px] h-1 rounded-full bg-border" aria-hidden="true" />
      <span class="absolute inset-x-[9px] top-[9px] h-1" aria-hidden="true">
        <span class="absolute h-1 rounded-full bg-accent" :style="trackStyle" />
      </span>
      <input
        type="range"
        :min="MIN_YEAR"
        :max="LAST_YEAR"
        step="1"
        :value="handles[0]"
        :aria-label="handleLabel(0)"
        @input="onHandleInput(0, $event)"
        @change="commit"
      />
      <input
        type="range"
        :min="MIN_YEAR"
        :max="LAST_YEAR"
        step="1"
        :value="handles[1]"
        :aria-label="handleLabel(1)"
        @input="onHandleInput(1, $event)"
        @change="commit"
      />
    </div>
    <p v-if="isLongRange" class="text-xs text-subtle">A range spans up to {{ ANALYSE_MAX_YEARS }} years.</p>
  </div>
</template>

<style scoped>
/* A sideways drag along the chart moves a handle; an up and down one still scrolls the panel. */
.chart {
  touch-action: pan-y;
}

/* Two native range inputs share one track; only their thumbs take the pointer. */
.dual-range input {
  position: absolute;
  inset: 0;
  width: 100%;
  margin: 0;
  background: none;
  pointer-events: none;
  appearance: none;
  -webkit-appearance: none;
}
.dual-range input::-webkit-slider-runnable-track {
  background: transparent;
}
.dual-range input::-webkit-slider-thumb {
  pointer-events: auto;
  appearance: none;
  -webkit-appearance: none;
  width: 18px;
  height: 18px;
  margin-top: 2px;
  border: 2px solid var(--surface);
  border-radius: 50%;
  background: var(--accent);
  box-shadow: 0 0 0 1px var(--accent);
  cursor: ew-resize;
}
.dual-range input::-moz-range-thumb {
  pointer-events: auto;
  box-sizing: border-box;
  width: 18px;
  height: 18px;
  border: 2px solid var(--surface);
  border-radius: 50%;
  background: var(--accent);
  cursor: ew-resize;
}
.dual-range input:focus-visible::-webkit-slider-thumb {
  outline: 2px solid var(--focus);
  outline-offset: 2px;
}
.dual-range input:focus-visible::-moz-range-thumb {
  outline: 2px solid var(--focus);
  outline-offset: 2px;
}
</style>
