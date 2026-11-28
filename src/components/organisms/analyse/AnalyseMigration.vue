<script setup lang="ts">
/**
 * Migration: the species' records in each month (all of Analyse's years added together) as bars, one month picked
 * and drawn on the map, with play, back and on to step through the year. Under a measure that adjusts for recording
 * effort (see AnalyseSettings), the bars show its share or rate, and the map evens out how much each month is
 * recorded.
 */
import { useStore } from '@nanostores/vue';
import { computed } from 'vue';
import SkeletonBlock from '~/components/atoms/SkeletonBlock.vue';
import UiIcon from '~/components/atoms/UiIcon.vue';
import InfoTip from '~/components/molecules/InfoTip.vue';
import { usePlayback } from '~/composables/usePlayback';
import { formatFineShare, formatRate, formatShare } from '~/lib/analyse/effort';
import { monthValues } from '~/lib/analyse/months';
import { PLAYBACK_SPEEDS, wrapStep } from '~/lib/analyse/timeline';
import { full, MONTH_NAMES } from '~/lib/format';
import { MONTHS_IN_YEAR, type UiErrorKind } from '~/lib/gbif';
import { $analyseGroup, $analyseMonth, $analysePlayback } from '~/stores/analyse';
import { $mapLoad } from '~/stores/map-messages';
import { $migrationMonths } from '~/stores/migration';

/** The tallest bar's height in px; every bar keeps a sliver so a month with no records still shows. */
const BAR_MAX_PX = 88;
const BAR_MIN_PX = 3;

/** The months' load, which the panel runs (see useMigrationMonths). */
defineProps<{ loading: boolean; error: UiErrorKind | null }>();

const month = useStore($analyseMonth);
const group = useStore($analyseGroup);
const months = useStore($migrationMonths);
const measure = computed(() => months.value?.measure ?? 'none');

/** What each bar stands for under the measure: records, a share or a rate. */
const values = computed(() =>
  months.value ? monthValues(months.value.measure, months.value.species, months.value.baseline) : [],
);
const peak = computed(() => Math.max(Number.MIN_VALUE, ...values.value));
const bars = computed(() =>
  values.value.map((value, index) => ({
    month: index + 1,
    height: BAR_MIN_PX + Math.round((value / peak.value) * BAR_MAX_PX),
    label: `${MONTH_NAMES[index]}, ${valueText(value)}`,
  })),
);
const monthValue = computed(() => values.value[month.value - 1]);

/** A bar's value in the words of its measure ("12% of bird records"). */
function valueText(value: number): string {
  if (measure.value === 'group') return `${formatShare(value)} of ${group.value?.name ?? 'group'} records`;
  if (measure.value === 'world') return `${formatRate(value)} per million records`;
  if (measure.value === 'species') return `${formatFineShare(value)} of its records`;
  return `${full(value)} record${value === 1 ? '' : 's'}`;
}

/** The chart's name for screen readers, by its measure. */
const chartLabel = computed(() => (measure.value === 'none' ? 'Records by month' : 'Share of records by month'));

const setMonth = (value: number) => $analyseMonth.set(value);
const stepMonth = (delta: number) => setMonth(wrapStep(month.value, delta, 1, MONTHS_IN_YEAR));
const { isPlaying, toggle } = usePlayback(
  () => stepMonth(1),
  () => !$mapLoad.get().loading,
  () => PLAYBACK_SPEEDS[$analysePlayback.get()].intervalMs,
);
</script>

<template>
  <div class="flex flex-col gap-4 text-sm">
    <div class="flex items-baseline justify-between">
      <span class="flex items-center gap-1">
        <span class="font-display text-2xl font-semibold" aria-live="polite">{{ MONTH_NAMES[month - 1] }}</span>
        <InfoTip label="About Migration">
          Where it was recorded in each month, with all the years above added together.
        </InfoTip>
      </span>
      <span v-if="monthValue !== undefined" class="text-muted tabular-nums" aria-live="polite">
        <strong class="font-medium text-text">{{ valueText(monthValue) }}</strong>
      </span>
    </div>

    <p v-if="error && !months" class="grid h-28 place-items-center text-xs text-muted">
      Month counts are unavailable right now.
    </p>
    <SkeletonBlock v-else-if="!months" height="7rem" label="Loading records by month" />
    <div v-else :class="{ 'opacity-60': loading }">
      <div role="group" :aria-label="chartLabel" class="grid h-24 grid-cols-12 items-end gap-1">
        <button
          v-for="bar in bars"
          :key="bar.month"
          type="button"
          class="month-bar flex h-full items-end"
          :aria-label="bar.label"
          :aria-pressed="bar.month === month"
          @click="setMonth(bar.month)"
        >
          <span
            class="block w-full rounded-t-[3px]"
            :class="bar.month === month ? 'bg-accent' : 'bg-[var(--ramp-4)]'"
            :style="{ height: `${bar.height}px` }"
          />
        </button>
      </div>
      <div class="mt-1 grid grid-cols-12 gap-1 text-center text-[0.6875rem]" aria-hidden="true">
        <span v-for="bar in bars" :key="bar.month" :class="bar.month === month ? 'text-accent' : 'text-subtle'">
          {{ MONTH_NAMES[bar.month - 1]![0] }}
        </span>
      </div>
    </div>

    <div class="flex items-center gap-2">
      <button
        type="button"
        class="grid size-11 place-items-center rounded-md bg-accent text-accent-contrast"
        :aria-label="isPlaying ? 'Pause' : 'Play'"
        @click="toggle"
      >
        <UiIcon :name="isPlaying ? 'pause' : 'play'" class="size-5" />
      </button>
      <button
        type="button"
        class="step-button grid size-10 place-items-center rounded-md border border-border hover:bg-surface-2"
        aria-label="Previous month"
        @click="stepMonth(-1)"
      >
        <UiIcon name="chevron-left" />
      </button>
      <button
        type="button"
        class="step-button grid size-10 place-items-center rounded-md border border-border hover:bg-surface-2"
        aria-label="Next month"
        @click="stepMonth(1)"
      >
        <UiIcon name="chevron-right" />
      </button>
    </div>
  </div>
</template>

<style scoped>
.month-bar:focus-visible {
  outline: 2px solid var(--focus);
  outline-offset: 2px;
}
@media (pointer: coarse) {
  .step-button {
    width: 2.75rem;
    height: 2.75rem;
  }
}
</style>
