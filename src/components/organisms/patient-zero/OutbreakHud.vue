<script setup lang="ts">
/** The state of the invasion over the globe: the year, how much of the world is held and how alarmed it is. */
import { computed } from 'vue';
import QuietIconButton from '~/components/molecules/QuietIconButton.vue';
import { yearOf } from '~/lib/patient-zero/calendar';
import { WIN_SHARE } from '~/lib/patient-zero/game';
import { WORLD_STEPS } from '~/lib/patient-zero/response';
import { percentText } from '~/lib/patient-zero/score';
import type { Game } from '~/lib/patient-zero/types';

const props = defineProps<{ game: Game }>();
defineEmits<{ leave: [] }>();

const share = computed(() => props.game.shares.at(-1) ?? 0);
const alarm = computed(() => Math.round(props.game.alarm));
const winMark = `${WIN_SHARE * 100}%`;
</script>

<template>
  <div class="pointer-events-none absolute inset-x-3 top-3 flex items-start justify-between gap-2">
    <div
      role="group"
      aria-label="How the invasion stands"
      class="flex min-w-0 items-center gap-x-4 rounded-lg border border-border bg-surface px-3 py-2 sm:gap-x-6 sm:px-4"
    >
      <div class="font-display text-2xl tabular-nums">{{ yearOf(game.turn) }}</div>
      <div class="w-24 sm:w-36">
        <div class="flex justify-between gap-2 text-xs text-muted">
          World held <span class="text-text tabular-nums">{{ percentText(share) }}</span>
        </div>
        <div
          class="meter"
          role="meter"
          aria-label="World held"
          :aria-valuenow="Math.round(share * 100)"
          aria-valuemin="0"
          aria-valuemax="100"
          :title="`Hold ${winMark} to win`"
        >
          <span class="held" :style="{ width: `${share * 100}%` }" />
          <i class="mark goal" :style="{ left: winMark }" />
        </div>
      </div>
      <div class="w-20 sm:w-32">
        <div class="flex justify-between gap-2 text-xs text-muted">
          Alarm <span class="text-text tabular-nums">{{ alarm }}</span>
        </div>
        <div
          class="meter"
          role="meter"
          aria-label="World alarm"
          :aria-valuenow="alarm"
          aria-valuemin="0"
          aria-valuemax="100"
        >
          <span class="alarm" :style="{ width: `${alarm}%` }" />
          <i v-for="step in WORLD_STEPS" :key="step.from" class="mark" :style="{ left: `${step.from}%` }" />
        </div>
      </div>
    </div>
    <div class="pointer-events-auto rounded-lg border border-border bg-surface">
      <QuietIconButton
        icon="close"
        label="Leave this game"
        title="Leave this game (it is saved)"
        @click="$emit('leave')"
      />
    </div>
  </div>
</template>

<style scoped>
.meter {
  position: relative;
  height: 0.5rem;
  margin-top: 0.3rem;
  border-radius: var(--radius-sm);
  background: var(--surface-3);
  overflow: clip;
}

.meter span {
  position: absolute;
  inset: 0 auto 0 0;
  transition: width var(--dur-slow) var(--ease);
}

.held {
  background: var(--ramp-4);
}

.alarm {
  background: var(--danger);
}

.mark {
  position: absolute;
  inset-block: 0;
  width: 1px;
  background: var(--text-subtle);
}

.goal {
  width: 2px;
  background: var(--text);
}
</style>
