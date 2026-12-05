<script setup lang="ts">
/**
 * Migration: the species' records in each month (all of Analyse's years added together) as bars, one month picked
 * and drawn on the map, with play, back and on to step through the year. Under a measure that adjusts for recording
 * effort (see AnalyseSettings), the bars show its share or rate, and the map evens out how much each month is
 * recorded.
 */
import { useStore } from '@nanostores/vue';
import SkeletonBlock from '~/components/atoms/SkeletonBlock.vue';
import InfoTip from '~/components/molecules/InfoTip.vue';
import type { AnalysePlayback } from '~/composables/useAnalysePlayback';
import { useMigrationMeasure } from '~/composables/useMigrationMeasure';
import { MONTH_NAMES } from '~/lib/format';
import type { UiErrorKind } from '~/lib/gbif';
import { $analyseMonth } from '~/stores/analyse';
import AnalyseMigrationBars from './AnalyseMigrationBars.vue';
import AnalysePlaybackControls from './AnalysePlaybackControls.vue';

/** The tallest bar's height in px. */
const BAR_MAX_PX = 88;

/** The months' load, which the panel runs (see useMigrationMonths). */
defineProps<{ loading: boolean; error: UiErrorKind | null; playback: AnalysePlayback }>();

const month = useStore($analyseMonth);
const { months, currentText } = useMigrationMeasure();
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
      <span v-if="currentText" class="text-muted tabular-nums" aria-live="polite">
        <strong class="font-medium text-text">{{ currentText }}</strong>
      </span>
    </div>

    <p v-if="error && !months" class="grid h-28 place-items-center text-xs text-muted">
      Month counts are unavailable right now.
    </p>
    <SkeletonBlock v-else-if="!months" height="7rem" label="Loading records by month" />
    <AnalyseMigrationBars v-else class="h-28" :class="{ 'opacity-60': loading }" :bar-max-px="BAR_MAX_PX" />

    <AnalysePlaybackControls :playback="playback" />
  </div>
</template>
