<script setup lang="ts">
/**
 * The timeline shown while Analyse's panel is closed, from the rail breakpoint (phones have AnalyseDialTray): back,
 * play and on, the value for the month or year showing, floating over the map, adding the view's bars (which pick a
 * step as they do in the panel) once there's room for them.
 */
import { computed } from 'vue';
import UiIcon from '~/components/atoms/UiIcon.vue';
import type { AnalysePlayback } from '~/composables/useAnalysePlayback';
import { useAnalyseReadout } from '~/composables/useAnalyseReadout';
import { useMigrationMeasure } from '~/composables/useMigrationMeasure';
import { useSpreadMeasure } from '~/composables/useSpreadMeasure';
import AnalyseMigrationBars from './AnalyseMigrationBars.vue';
import AnalyseSpreadBars from './AnalyseSpreadBars.vue';

/** The bars' height here: a strip, not the panel's chart. */
const BAR_MAX_PX = 32;

const props = defineProps<{ playback: AnalysePlayback }>();

const migration = useMigrationMeasure();
const spread = useSpreadMeasure();
const isMigration = computed(() => props.playback.unit.value === 'month');
const readout = useAnalyseReadout(isMigration);
const hasBars = computed(() => (isMigration.value ? !!migration.months.value : !!spread.spreadBars.value));
</script>

<template>
  <div class="player-region floating pointer-events-none absolute z-[1] flex">
    <div
      role="group"
      aria-label="Timeline"
      data-tour="analyse-player"
      class="pointer-events-auto flex min-w-0 max-w-full items-center gap-3 rounded-lg border border-border bg-surface p-1.5 pr-4 shadow-panel"
    >
      <div class="flex items-center gap-0.5">
        <button
          type="button"
          class="step-button grid size-10 place-items-center rounded-md text-muted hover:bg-surface-2 hover:text-text"
          :aria-label="`Previous ${playback.unit.value}`"
          @click="playback.step(-1)"
        >
          <UiIcon name="chevron-left" />
        </button>
        <button
          type="button"
          class="grid size-11 place-items-center rounded-md bg-accent text-accent-contrast"
          :aria-label="playback.isPlaying.value ? 'Pause' : 'Play'"
          @click="playback.toggle"
        >
          <UiIcon :name="playback.isPlaying.value ? 'pause' : 'play'" class="size-5" />
        </button>
        <button
          type="button"
          class="step-button grid size-10 place-items-center rounded-md text-muted hover:bg-surface-2 hover:text-text"
          :aria-label="`Next ${playback.unit.value}`"
          @click="playback.step(1)"
        >
          <UiIcon name="chevron-right" />
        </button>
      </div>

      <template v-if="hasBars">
        <AnalyseMigrationBars v-if="isMigration" :bar-max-px="BAR_MAX_PX" class="bar-strip w-60 min-w-0 shrink" />
        <AnalyseSpreadBars v-else :bar-max-px="BAR_MAX_PX" class="bar-strip w-60 min-w-0 shrink" />
      </template>

      <div class="ml-1 flex flex-col items-end leading-tight" aria-live="polite">
        <template v-if="readout">
          <span class="font-display text-lg font-semibold tabular-nums">{{ readout.amount }}</span>
          <span class="text-xs text-muted">{{ readout.unit }}</span>
        </template>
      </div>
    </div>
  </div>
</template>

<style scoped>
/* From the rail breakpoint: clear of the legend dock (16.5rem) and its slide-away tab on the left, and of the zoom
   buttons on the right. Once the bars show there's room to mirror the left inset, centring the player on the page.
   With the dock slid away only its tab is left at the edge, so the player centres on the page, moving with the dock. */
@media (min-width: 768px) {
  .floating {
    left: 19.5rem;
    right: 4.5rem;
    bottom: 0.75rem;
    justify-content: center;
    transition:
      left var(--dur-fast) var(--ease),
      right var(--dur-fast) var(--ease);
  }
  :global(.explorer-overlay:has(.bottom-dock.stashed) .player-region.floating) {
    left: 4.5rem;
    right: 4.5rem;
  }
}
/* The bars need about 7rem beside the buttons and label; narrower, they'd squash and their labels spill out. */
.bar-strip {
  display: none;
}
@media (min-width: 1100px) {
  .floating {
    right: 19.5rem;
  }
  .floating .bar-strip {
    display: block;
  }
}
@media (pointer: coarse) {
  .step-button {
    width: 2.75rem;
    height: 2.75rem;
  }
}
</style>
