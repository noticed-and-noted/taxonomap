<script setup lang="ts">
/**
 * Spread: where the species was recorded for the first time, cell by cell, year by year across Analyse's range.
 * The bars and the map follow the same settings (see AnalyseSettings): cells first recorded each year above
 * those recorded before, or the heat map's records each year, adjusted as the map is. The map draws the year picked,
 * which a click or a drag along the bars chooses.
 */
import { useStore } from '@nanostores/vue';
import SkeletonBlock from '~/components/atoms/SkeletonBlock.vue';
import InfoTip from '~/components/molecules/InfoTip.vue';
import type { AnalysePlayback } from '~/composables/useAnalysePlayback';
import { useSpreadMeasure } from '~/composables/useSpreadMeasure';
import type { UiErrorKind } from '~/lib/gbif';
import { full } from '~/lib/format';
import { $analyseMinRecords, $spreadYearOnly } from '~/stores/analyse';
import { $spreadYear } from '~/stores/spread';
import AnalysePlaybackControls from './AnalysePlaybackControls.vue';
import AnalyseSpreadBars from './AnalyseSpreadBars.vue';

/** The tallest bar's height in px. */
const BAR_MAX_PX = 88;

/** The cells' load and their baselines', which the panel runs (see useSpreadCells and useSpreadBaselines). */
defineProps<{ loading: boolean; error: UiErrorKind | null; playback: AnalysePlayback }>();

const year = useStore($spreadYear);
const isYearOnly = useStore($spreadYearOnly);
const minRecords = useStore($analyseMinRecords);
const { spreadBars, measure, current, valueText } = useSpreadMeasure();
</script>

<template>
  <div class="flex flex-col gap-4 text-sm">
    <div class="flex items-baseline justify-between">
      <span class="flex items-center gap-1">
        <span class="font-display text-2xl font-semibold tabular-nums" aria-live="polite">{{ year }}</span>
        <InfoTip label="About Spread">
          Where it was recorded for the first time, cell by cell, as the years go by. A cell counts once it has
          {{ minRecords }} records. Drag along the bars to move through the years.
        </InfoTip>
      </span>
      <span v-if="current && measure === 'cells'" class="text-muted tabular-nums" aria-live="polite">
        <!-- Cells come from GBIF's tiles, whose counts are estimates. -->
        About <strong class="font-medium text-text">{{ full(current.fresh) }}</strong> new
        {{ current.fresh === 1 ? 'cell' : 'cells' }} ·
        {{ full(current.value) }}
        {{ isYearOnly ? `recorded in ${year}` : 'in all' }}
      </span>
      <span v-else-if="current" class="text-muted tabular-nums" aria-live="polite">
        <strong class="font-medium text-text">{{ valueText(current.value) }}</strong>
        {{ isYearOnly ? '' : 'so far' }}
      </span>
    </div>

    <!-- The bars wait for the cells and any baseline the settings need, so either failing leaves them missing. -->
    <p v-if="error && !spreadBars" class="grid h-28 place-items-center text-xs text-muted">
      The spread is unavailable right now.
    </p>
    <SkeletonBlock v-else-if="loading || !spreadBars" height="7rem" label="Loading the spread" />
    <!-- The same height as Migration's chart, so switching views doesn't move what's below. -->
    <AnalyseSpreadBars v-else class="h-28" :bar-max-px="BAR_MAX_PX" />

    <AnalysePlaybackControls :playback="playback" />
  </div>
</template>
