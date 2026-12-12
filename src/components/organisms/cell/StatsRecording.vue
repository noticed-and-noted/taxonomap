<script setup lang="ts">
/**
 * The Stats tab's second section, on how well the cell is recorded: the species accumulation curve, carried on to
 * twice the records, against the richness estimate, recorders, species seen once and the latest record, records by year and by month, and what
 * kind of records they are.
 */
import { scaleLinear } from 'd3-scale';
import { computed } from 'vue';
import ChartTip from '~/components/atoms/ChartTip.vue';
import ChartFrame from '~/components/molecules/ChartFrame.vue';
import RadialSeasonality from '~/components/molecules/RadialSeasonality.vue';
import { useChartHover } from '~/composables/useChartHover';
import { compact, full, percent } from '~/lib/format';
import { yearSpans, type RecordKind } from '~/lib/stats/recording';
import type { CurvePoint } from '~/lib/stats/richness';
import { RECENT_RECORDS_SHARE, type CellSummary } from '~/lib/stats/summary';

const props = defineProps<{
  summary: CellSummary;
  months: readonly number[];
  /** Species in a well-recorded cell nearby, the likely range's top; null until the neighbours load. */
  ceiling: number | null;
}>();

/** The curve's box. */
const CURVE_WIDTH = 360;
const CURVE_HEIGHT = 120;
/** Room under the curve for the record counts and the axis label, and to its left for the species counts and the axis label. */
const AXIS_HEIGHT = 30;
const AXIS_WIDTH = 44;
/** Room at the right so the dot on the curve's end isn't cut off. */
const END_DOT_ROOM = 4;
const PLOT_WIDTH = CURVE_WIDTH - AXIS_WIDTH - END_DOT_ROOM;
/** Labels aimed for on each axis; the scale rounds to tidy numbers. */
const AXIS_LABELS = 4;
/** Room kept at the right edge, so the last record count is not cut off. */
const LABEL_MARGIN = 14;
/** Room above the likely range, for its label when the band is too thin to hold it. */
const CURVE_HEADROOM = 1.15;
/** The band height, in the chart's units, that fits the range's label inside it. */
const MIN_LABEL_BAND = 16;
/** How far the range's label sits in from the chart's right edge. */
const LABEL_INSET = 6;
const KIND_LABELS: Readonly<Record<RecordKind, string>> = {
  observations: 'Observations',
  specimens: 'Specimens',
  other: 'Other',
};
const KIND_FILLS: Readonly<Record<RecordKind, string>> = {
  observations: 'var(--ramp-4)',
  specimens: 'var(--ramp-2)',
  other: 'var(--surface-3)',
};

const estimate = computed(() => props.summary.estimate);
/** The likely range's top, when a well-recorded cell nearby holds more than the estimate. */
const rangeTop = computed(() => {
  const floor = estimate.value?.species ?? 0;
  return props.ceiling && props.ceiling > floor ? props.ceiling : null;
});
const curveTop = computed(() => (rangeTop.value ?? estimate.value?.species ?? 0) * CURVE_HEADROOM);
const curveRecords = computed(() => estimate.value?.curve.at(-1)?.records ?? 0);
/** The records the x axis runs to: the end of the extrapolation. */
const axisRecords = computed(() => estimate.value?.extension.at(-1)?.records || 1);

/** A point of the curve in the chart's box. */
function toPlot({ records, species }: CurvePoint): { pointX: number; pointY: number } {
  return {
    pointX: AXIS_WIDTH + (records / axisRecords.value) * PLOT_WIDTH,
    pointY: CURVE_HEIGHT - (species / curveTop.value) * CURVE_HEIGHT,
  };
}

/** An SVG path through points of the chart's box. */
function pathThrough(points: readonly { pointX: number; pointY: number }[]): string {
  return points
    .map(({ pointX, pointY }, index) => `${index ? 'L' : 'M'}${pointX.toFixed(1)},${pointY.toFixed(1)}`)
    .join(' ');
}

const curvePoints = computed(() => (estimate.value?.curve ?? []).map(toPlot));
const curvePath = computed(() => pathThrough(curvePoints.value));
const extensionPath = computed(() => pathThrough((estimate.value?.extension ?? []).map(toPlot)));
const lastCurvePoint = computed(() => curvePoints.value.at(-1));
/** The curve closed down to the records axis, shaded so the climb reads at a glance. */
const curveArea = computed(() =>
  lastCurvePoint.value
    ? `${curvePath.value} L${lastCurvePoint.value.pointX},${CURVE_HEIGHT} L${AXIS_WIDTH},${CURVE_HEIGHT} Z`
    : '',
);
const spans = computed(() => yearSpans(props.summary.years, props.summary.records));
/** Record counts along the curve's foot, left out at 0 where the species axis starts. */
const recordTicks = computed(() =>
  scaleLinear()
    .domain([0, axisRecords.value])
    .ticks(AXIS_LABELS)
    .filter((records) => records > 0)
    .map((records) => ({ records, tickX: AXIS_WIDTH + (records / axisRecords.value) * PLOT_WIDTH }))
    .filter(({ tickX }) => tickX <= CURVE_WIDTH - LABEL_MARGIN),
);
/** Species counts up the curve's side, up to the estimate. */
const speciesTicks = computed(() =>
  scaleLinear()
    .domain([0, curveTop.value])
    .ticks(AXIS_LABELS)
    .filter((species) => species <= (rangeTop.value ?? estimate.value?.species ?? 0))
    .map((species) => ({ species, tickY: CURVE_HEIGHT - (species / curveTop.value) * CURVE_HEIGHT })),
);
const curveHover = useChartHover();
const hoveredCurvePoint = computed(() => {
  const index = curveHover.hover.value?.index;
  return index === undefined ? undefined : curvePoints.value[index];
});
const curveTip = computed(() => {
  const index = curveHover.hover.value?.index;
  const point = index === undefined ? undefined : estimate.value?.curve[index];
  if (!point) return null;
  const year = spans.value.findLast((span) => span.from < point.records)?.year;
  return { records: point.records, species: Math.round(point.species), year };
});
/** The likely range's floor (Chao1) and top in the chart's box; with no top, the floor is a line alone. */
const floorY = computed(() => CURVE_HEIGHT - ((estimate.value?.species ?? 0) / curveTop.value) * CURVE_HEIGHT);
const topY = computed(() => CURVE_HEIGHT - CURVE_HEIGHT / CURVE_HEADROOM);
/** The range's label sits inside it when the band is tall enough, else above it. */
const labelY = computed(() =>
  rangeTop.value && floorY.value - topY.value >= MIN_LABEL_BAND ? (topY.value + floorY.value) / 2 + 4 : topY.value - 3,
);
const recentRecords = computed(() => Math.round(props.summary.records * RECENT_RECORDS_SHARE));
/** How fast new species turn up: what the latest records added, and the rate now from the curve's final slope. */
const paceText = computed(() => {
  if (!estimate.value) return '';
  const added = `The last ${compact(recentRecords.value)} records added ${full(Math.round(estimate.value.recentGain))} new species`;
  if (!estimate.value.slope) return `${added}.`;
  return `${added}, and about 1 record in ${full(Math.round(1 / estimate.value.slope))} is a new species now.`;
});
const busiestYear = computed(() => Math.max(1, ...props.summary.years.map((year) => year.records)));
/** Shows the tip for the recorded curve's point nearest the pointer's x; past its end, the last point. */
function showCurvePoint(event: PointerEvent): void {
  const box = (event.currentTarget as SVGSVGElement).getBoundingClientRect();
  const lastIndex = curvePoints.value.length - 1;
  const plotX = ((event.clientX - box.left) / box.width) * CURVE_WIDTH - AXIS_WIDTH;
  const recordsShare = (plotX / PLOT_WIDTH) * (axisRecords.value / (curveRecords.value || 1));
  const index = Math.round(Math.min(Math.max(recordsShare, 0), 1) * lastIndex);
  const point = curvePoints.value[index]!;
  const viewHeight = CURVE_HEIGHT + AXIS_HEIGHT;
  curveHover.showAt(
    {
      x: box.left + (point.pointX / CURVE_WIDTH) * box.width,
      y: box.top + (point.pointY / viewHeight) * box.height,
    },
    index,
  );
}
const yearHover = useChartHover();
const kindHover = useChartHover();
const tiles = computed(() => [
  { label: 'recorders', value: props.summary.recorders === null ? '–' : full(props.summary.recorders) },
  { label: 'species seen once', value: estimate.value ? full(estimate.value.seenOnce) : '–' },
  { label: 'latest record', value: props.summary.latestYear === null ? '–' : String(props.summary.latestYear) },
]);
</script>

<template>
  <section aria-labelledby="stats-recording" class="space-y-5">
    <h3 id="stats-recording" class="font-display text-lg leading-tight">How well recorded</h3>

    <ChartFrame v-if="estimate" title="Species found as records grow" compact>
      <svg
        :viewBox="`0 0 ${CURVE_WIDTH} ${CURVE_HEIGHT + AXIS_HEIGHT}`"
        class="h-auto w-full"
        aria-hidden="true"
        @pointerdown="showCurvePoint"
        @pointermove="showCurvePoint"
        @pointerleave="curveHover.leave"
      >
        <line
          v-for="tick in speciesTicks"
          :key="`grid-${tick.species}`"
          :x1="AXIS_WIDTH"
          :x2="CURVE_WIDTH"
          :y1="tick.tickY"
          :y2="tick.tickY"
          :stroke="tick.species ? 'var(--border)' : 'var(--border-strong)'"
          vector-effect="non-scaling-stroke"
        />
        <rect
          v-if="rangeTop"
          :x="AXIS_WIDTH"
          :y="topY"
          :width="CURVE_WIDTH - AXIS_WIDTH"
          :height="floorY - topY"
          fill="var(--ramp-4)"
          fill-opacity="0.12"
        />
        <line
          v-for="edgeY in rangeTop ? [topY, floorY] : [floorY]"
          :key="edgeY"
          :x1="AXIS_WIDTH"
          :x2="CURVE_WIDTH"
          :y1="edgeY"
          :y2="edgeY"
          stroke="var(--text-subtle)"
          stroke-dasharray="3 4"
          vector-effect="non-scaling-stroke"
        />
        <path :d="curveArea" fill="var(--ramp-4)" fill-opacity="0.15" />
        <path
          :d="curvePath"
          fill="none"
          stroke="var(--ramp-4)"
          stroke-width="2"
          stroke-linejoin="round"
          vector-effect="non-scaling-stroke"
        />
        <path
          :d="extensionPath"
          fill="none"
          stroke="var(--ramp-4)"
          stroke-width="2"
          stroke-dasharray="4 4"
          vector-effect="non-scaling-stroke"
        />
        <circle
          v-if="lastCurvePoint"
          :cx="lastCurvePoint.pointX"
          :cy="lastCurvePoint.pointY"
          r="3"
          fill="var(--ramp-4)"
        />
        <text
          :x="CURVE_WIDTH - LABEL_INSET"
          :y="labelY"
          text-anchor="end"
          class="fill-[var(--text-subtle)] text-[0.6875rem]"
        >
          <template v-if="rangeTop">
            likely ~{{ full(Math.round(estimate.species)) }}–{{ full(rangeTop) }} species
          </template>
          <template v-else>at least ~{{ full(Math.round(estimate.species)) }} species</template>
        </text>
        <text
          v-for="tick in speciesTicks"
          :key="`species-${tick.species}`"
          :x="AXIS_WIDTH - 4"
          :y="tick.tickY + 3"
          text-anchor="end"
          class="fill-[var(--text-subtle)] text-[0.6875rem]"
        >
          {{ compact(tick.species) }}
        </text>
        <text
          v-for="tick in recordTicks"
          :key="`records-${tick.records}`"
          :x="tick.tickX"
          :y="CURVE_HEIGHT + 11"
          text-anchor="middle"
          class="fill-[var(--text-subtle)] text-[0.6875rem]"
        >
          {{ compact(tick.records) }}
        </text>
        <text
          :transform="`translate(9 ${CURVE_HEIGHT / 2}) rotate(-90)`"
          text-anchor="middle"
          class="fill-[var(--text-subtle)] text-[0.6875rem]"
        >
          Species
        </text>
        <text
          :x="AXIS_WIDTH + PLOT_WIDTH / 2"
          :y="CURVE_HEIGHT + AXIS_HEIGHT - 3"
          text-anchor="middle"
          class="fill-[var(--text-subtle)] text-[0.6875rem]"
        >
          Records
        </text>
        <circle
          v-if="hoveredCurvePoint"
          :cx="hoveredCurvePoint.pointX"
          :cy="hoveredCurvePoint.pointY"
          r="4"
          fill="var(--ramp-4)"
          stroke="var(--surface)"
          stroke-width="2"
        />
      </svg>
      <ChartTip
        v-if="curveHover.hover.value && curveTip"
        :x="curveHover.hover.value.x"
        :y="curveHover.hover.value.y"
        class="whitespace-nowrap"
        @dismiss="curveHover.clear"
      >
        <span class="font-medium text-text">{{ full(curveTip.records) }} records</span>
        <span class="text-subtle"> · ~{{ full(curveTip.species) }} species</span>
        <span v-if="curveTip.year" class="block text-subtle">around {{ curveTip.year }}</span>
      </ChartTip>
      <p class="mt-1 text-muted">{{ paceText }} The dashed line shows where twice the records would likely lead.</p>
    </ChartFrame>

    <dl class="grid grid-cols-3 gap-2">
      <div v-for="tile in tiles" :key="tile.label" class="rounded-md bg-surface-2 px-3 py-2">
        <dt class="text-xs text-muted">{{ tile.label }}</dt>
        <dd class="font-display text-xl tabular-nums">{{ tile.value }}</dd>
      </div>
    </dl>

    <ChartFrame title="Records by year" :caption="`${summary.years[0]?.year}–${summary.years.at(-1)?.year}`" compact>
      <div class="flex h-16 items-end gap-px" aria-hidden="true">
        <div
          v-for="(year, index) in summary.years"
          :key="year.year"
          class="flex h-full flex-1 items-end transition-opacity"
          :class="{ 'opacity-40': yearHover.isDimmed(index) }"
          @pointerdown="yearHover.show($event, index)"
          @pointermove="yearHover.show($event, index)"
          @pointerleave="yearHover.leave"
        >
          <div
            class="w-full rounded-t-sm bg-[var(--ramp-4)]"
            :style="{ height: `${Math.max((year.records / busiestYear) * 100, year.records ? 4 : 0)}%` }"
          />
        </div>
      </div>
      <ChartTip
        v-if="yearHover.hover.value && summary.years[yearHover.hover.value.index]"
        :x="yearHover.hover.value.x"
        :y="yearHover.hover.value.y"
        class="whitespace-nowrap"
        @dismiss="yearHover.clear"
      >
        <span class="font-medium text-text">{{ summary.years[yearHover.hover.value.index]?.year }}</span>
        <span class="text-subtle">
          · {{ full(summary.years[yearHover.hover.value.index]?.records ?? 0) }} records
        </span>
      </ChartTip>
      <template #table>
        <table>
          <thead>
            <tr>
              <th>Year</th>
              <th>Records</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="year in summary.years" :key="year.year">
              <td>{{ year.year }}</td>
              <td>{{ full(year.records) }}</td>
            </tr>
          </tbody>
        </table>
      </template>
    </ChartFrame>

    <RadialSeasonality :counts="months" title="Records by month" />

    <ChartFrame v-if="summary.kinds.length" title="Where the records come from" compact>
      <div class="flex h-3 gap-0.5 overflow-hidden rounded-sm" aria-hidden="true">
        <div
          v-for="(kind, index) in summary.kinds"
          :key="kind.kind"
          class="transition-opacity"
          :class="{ 'opacity-40': kindHover.isDimmed(index) }"
          :style="{ flexGrow: kind.share, flexBasis: 0, background: KIND_FILLS[kind.kind] }"
          @pointerdown="kindHover.show($event, index)"
          @pointermove="kindHover.show($event, index)"
          @pointerleave="kindHover.leave"
        />
      </div>
      <ChartTip
        v-if="kindHover.hover.value && summary.kinds[kindHover.hover.value.index]"
        :x="kindHover.hover.value.x"
        :y="kindHover.hover.value.y"
        class="whitespace-nowrap"
        @dismiss="kindHover.clear"
      >
        <span class="font-medium text-text">{{ KIND_LABELS[summary.kinds[kindHover.hover.value.index]!.kind] }}</span>
        <span class="text-subtle">
          · {{ full(summary.kinds[kindHover.hover.value.index]!.records) }} records ·
          {{ percent(summary.kinds[kindHover.hover.value.index]!.share) }}
        </span>
      </ChartTip>
      <ul class="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-muted">
        <li v-for="kind in summary.kinds" :key="kind.kind" class="flex items-center gap-1.5">
          <span class="size-2 rounded-full" :style="{ background: KIND_FILLS[kind.kind] }" aria-hidden="true" />
          {{ KIND_LABELS[kind.kind] }} {{ percent(kind.share) }}
        </li>
      </ul>
    </ChartFrame>
  </section>
</template>
