<script setup lang="ts">
/**
 * Spread: where the species was recorded for the first time, cell by cell, year by year across Analyse's range.
 * The bars and the map follow the same settings (see AnalyseSettings): cells first recorded each year above
 * those recorded before, or the heat map's records each year, adjusted as the map is. The map draws the year picked,
 * which a click or a drag along the bars chooses.
 */
import { useStore } from '@nanostores/vue';
import { computed } from 'vue';
import SkeletonBlock from '~/components/atoms/SkeletonBlock.vue';
import InfoTip from '~/components/molecules/InfoTip.vue';
import type { AnalysePlayback } from '~/composables/useAnalysePlayback';
import { useSpreadMeasure } from '~/composables/useSpreadMeasure';
import type { UiErrorKind } from '~/lib/gbif';
import { MIN_RECORDS } from '~/lib/analyse/spread';
import { full } from '~/lib/format';
import { $analyseTaxon, $spreadYearOnly } from '~/stores/analyse';
import { $analyseFilter } from '~/stores/map-filter';
import { $spreadCells, $spreadYear } from '~/stores/spread';
import AnalysePlaybackControls from './AnalysePlaybackControls.vue';
import AnalyseSpreadBars from './AnalyseSpreadBars.vue';
import AnalyseSpreadCountries from './AnalyseSpreadCountries.vue';

/** The tallest bar's height in px. */
const BAR_MAX_PX = 88;

/** The cells' load, which the panel runs (see useSpreadCells). */
defineProps<{ loading: boolean; error: UiErrorKind | null; playback: AnalysePlayback }>();

const analyseFilter = useStore($analyseFilter);
const speciesKey = useStore($analyseTaxon);
const year = useStore($spreadYear);
const cells = useStore($spreadCells);
const isYearOnly = useStore($spreadYearOnly);
const { spreadBars, measure, current, valueText, heatKey } = useSpreadMeasure();

/** The records to look through: Spread asks year by year itself. */
const filter = computed(() => {
  const { year: _years, ...rest } = analyseFilter.value ?? {};
  return rest;
});
</script>

<template>
  <div class="flex flex-col gap-4 text-sm">
    <div class="flex items-baseline justify-between">
      <span class="flex items-center gap-1">
        <span class="font-display text-2xl font-semibold tabular-nums" aria-live="polite">{{ year }}</span>
        <InfoTip label="About Spread">
          Where it was recorded for the first time, cell by cell, as the years go by. A cell counts once it has
          {{ MIN_RECORDS }} records. Drag along the bars to move through the years.
        </InfoTip>
      </span>
      <span v-if="current && measure === 'cells'" class="text-muted tabular-nums" aria-live="polite">
        <strong class="font-medium text-text">+{{ full(current.fresh) }}</strong> new cells · {{ full(current.value) }}
        {{ isYearOnly ? `recorded in ${year}` : 'in all' }}
      </span>
      <span v-else-if="current" class="text-muted tabular-nums" aria-live="polite">
        <strong class="font-medium text-text">{{ valueText(current.value) }}</strong>
        {{ isYearOnly ? '' : 'so far' }}
      </span>
    </div>

    <p v-if="error && !cells" class="grid h-28 place-items-center text-xs text-muted">
      The spread is unavailable right now.
    </p>
    <SkeletonBlock v-else-if="loading || !spreadBars" height="7rem" label="Loading the spread" />
    <div v-else>
      <AnalyseSpreadBars :bar-max-px="BAR_MAX_PX" />
      <div v-if="measure !== 'cells'" class="mt-2 flex items-center gap-1.5 text-xs text-muted">
        <span class="hex-dot bg-[var(--ramp-4)]" aria-hidden="true" />{{ heatKey }}
      </div>
      <div v-else class="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
        <span class="flex items-center gap-1.5">
          <span class="hex-dot bg-[var(--ramp-7)]" aria-hidden="true" />New records
        </span>
        <span class="flex items-center gap-1.5">
          <span class="hex-dot bg-[var(--ramp-2)]" aria-hidden="true" />Existing records
        </span>
      </div>
    </div>

    <AnalysePlaybackControls :playback="playback" />

    <AnalyseSpreadCountries v-if="speciesKey !== null" :filter="filter" :species-key="speciesKey" />
  </div>
</template>

<style scoped>
.hex-dot {
  display: inline-block;
  width: 0.75rem;
  height: 0.875rem;
  clip-path: polygon(50% 0, 100% 25%, 100% 75%, 50% 100%, 0 75%, 0 25%);
}
</style>
