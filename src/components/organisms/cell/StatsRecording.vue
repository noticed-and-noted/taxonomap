<script setup lang="ts">
/**
 * The Stats tab's second section, on how well the cell is recorded: the species accumulation curve against the
 * richness estimate, recorders, species seen once and the latest record, records by year, and what kind of
 * records they are.
 */
import { computed } from 'vue';
import ChartFrame from '~/components/molecules/ChartFrame.vue';
import { compact, full, percent } from '~/lib/format';
import type { RecordKind } from '~/lib/stats/recording';
import { RECENT_RECORDS_SHARE, type CellSummary } from '~/lib/stats/summary';

const props = defineProps<{ summary: CellSummary }>();

/** The curve's box. */
const CURVE_WIDTH = 360;
const CURVE_HEIGHT = 120;
/** Room above the estimate line, so the curve never touches the top. */
const CURVE_HEADROOM = 1.08;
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
const curveTop = computed(() => (estimate.value?.species ?? 0) * CURVE_HEADROOM);
const curvePath = computed(() => {
  const points = estimate.value?.curve ?? [];
  const lastRecords = points.at(-1)?.records || 1;
  return points
    .map(({ records, species }, index) => {
      const pointX = (records / lastRecords) * CURVE_WIDTH;
      const pointY = CURVE_HEIGHT - (species / curveTop.value) * CURVE_HEIGHT;
      return `${index ? 'L' : 'M'}${pointX.toFixed(1)},${pointY.toFixed(1)}`;
    })
    .join(' ');
});
const estimateY = computed(() => CURVE_HEIGHT - CURVE_HEIGHT / CURVE_HEADROOM);
const recentRecords = computed(() => Math.round(props.summary.records * RECENT_RECORDS_SHARE));
const busiestYear = computed(() => Math.max(1, ...props.summary.years.map((year) => year.records)));
const tiles = computed(() => [
  { label: 'recorders', value: props.summary.recorders === null ? '–' : full(props.summary.recorders) },
  { label: 'species seen once', value: estimate.value ? full(estimate.value.seenOnce) : '–' },
  { label: 'latest record', value: props.summary.latestYear === null ? '–' : String(props.summary.latestYear) },
]);
</script>

<template>
  <section aria-labelledby="stats-recording" class="space-y-5">
    <h3 id="stats-recording" class="font-display text-lg leading-tight">How well recorded</h3>

    <ChartFrame
      v-if="estimate"
      title="New species per record"
      :caption="`likely ~${full(Math.round(estimate.species))}`"
      compact
    >
      <svg :viewBox="`0 0 ${CURVE_WIDTH} ${CURVE_HEIGHT}`" class="h-auto w-full" aria-hidden="true">
        <line
          x1="0"
          :x2="CURVE_WIDTH"
          :y1="estimateY"
          :y2="estimateY"
          stroke="var(--border-strong)"
          stroke-dasharray="4 4"
        />
        <path :d="curvePath" fill="none" stroke="var(--accent)" stroke-width="2" vector-effect="non-scaling-stroke" />
      </svg>
      <p class="mt-1 text-muted">
        The last {{ compact(recentRecords) }} records added {{ full(Math.round(estimate.recentGain)) }} new species. A
        curve still climbing means more species are waiting to be found.
      </p>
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
          v-for="year in summary.years"
          :key="year.year"
          class="flex-1 rounded-t-sm bg-accent"
          :style="{ height: `${Math.max((year.records / busiestYear) * 100, year.records ? 4 : 0)}%` }"
          :title="`${year.year}: ${full(year.records)} records`"
        />
      </div>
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

    <ChartFrame v-if="summary.kinds.length" title="Where the records come from" compact>
      <div class="flex h-3 gap-0.5 overflow-hidden rounded-sm" aria-hidden="true">
        <div
          v-for="kind in summary.kinds"
          :key="kind.kind"
          :style="{ flexGrow: kind.share, flexBasis: 0, background: KIND_FILLS[kind.kind] }"
        />
      </div>
      <ul class="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-muted">
        <li v-for="kind in summary.kinds" :key="kind.kind" class="flex items-center gap-1.5">
          <span class="size-2 rounded-full" :style="{ background: KIND_FILLS[kind.kind] }" aria-hidden="true" />
          {{ KIND_LABELS[kind.kind] }} {{ percent(kind.share) }}
        </li>
      </ul>
    </ChartFrame>
  </section>
</template>
