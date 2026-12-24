<script setup lang="ts">
/** The traveller's state over the globe: the date, how far there is to go, its energy and its wounds. */
import { computed } from 'vue';
import QuietIconButton from '~/components/molecules/QuietIconButton.vue';
import { pluralise } from '~/lib/format';
import { dateLabel } from '~/lib/long-way/calendar';
import { SPENT, WEARY_FROM } from '~/lib/long-way/condition';
import { FULL_HEALTH } from '~/lib/long-way/game';
import { powersOf } from '~/lib/long-way/powers';
import { kmToGo } from '~/lib/long-way/score';
import type { Trip } from '~/lib/long-way/travel';
import { WORN_OUT } from '~/lib/long-way/turn';
import type { Game, Journey } from '~/lib/long-way/types';

const props = defineProps<{ game: Game; journey: Journey; trip: Trip | undefined }>();
defineEmits<{ leave: [] }>();

const LOW_ENERGY = 25;

const energy = computed(() => Math.round(props.game.energy));
const isLow = computed(() => energy.value < LOW_ENERGY);
/** Energy and tiredness: now, after the trip being looked at, and the mark past which they start to tell. */
const gauges = computed(() => {
  const { game, trip } = props;
  const tired = Math.max(0, Math.min(WORN_OUT, game.tired + (trip?.tired ?? 0)));
  return [
    {
      ...{ label: 'Energy', name: 'Energy', width: 'w-24 sm:w-32', isBad: isLow.value },
      ...{ now: energy.value, after: Math.max(0, game.energy - (trip?.cost ?? 0)), mark: powersOf(game).heavyFrom },
    },
    {
      ...{ label: 'Tired', name: 'Tiredness', width: 'w-24 sm:w-20', isBad: game.tired >= SPENT },
      ...{ now: game.tired, after: tired, mark: WEARY_FROM },
    },
  ];
});
const daysLeft = computed(() => Math.max(0, props.journey.deadlineDays - props.game.day));
const distance = computed(() => Math.round(kmToGo(props.journey, props.game.cell)).toLocaleString('en-GB'));
</script>

<template>
  <div class="pointer-events-none absolute inset-x-3 top-3 flex items-start justify-between gap-2">
    <div
      role="group"
      aria-label="How the journey stands"
      class="hud flex items-center gap-x-3 rounded-lg border border-border bg-surface px-3 py-2 sm:gap-x-6 sm:px-4"
    >
      <div>
        <div class="font-display text-lg leading-tight">{{ dateLabel(journey, game.day) }}</div>
        <div class="text-xs whitespace-nowrap text-muted tabular-nums">
          <span :class="{ 'text-danger': daysLeft < 15 }">{{ daysLeft }} {{ pluralise(daysLeft, 'day') }}</span
          >, {{ distance }} km left
        </div>
      </div>
      <div class="space-y-1 sm:flex sm:gap-6 sm:space-y-0">
        <div v-for="gauge in gauges" :key="gauge.label" class="gauge text-xs text-muted" :class="gauge.width">
          <span>{{ gauge.label }}</span>
          <span class="text-right tabular-nums" :class="{ 'text-danger': gauge.isBad }">{{ gauge.now }}</span>
          <div
            class="meter"
            role="meter"
            :aria-label="gauge.name"
            :aria-valuenow="gauge.now"
            aria-valuemax="100"
            aria-valuemin="0"
          >
            <span
              class="spent"
              :class="{ low: gauge.isBad }"
              :style="{ width: `${Math.max(gauge.now, gauge.after)}%` }"
            />
            <span
              class="left"
              :class="{ low: gauge.isBad }"
              :style="{ width: `${Math.min(gauge.now, gauge.after)}%` }"
            />
            <i class="mark" :style="{ left: `${gauge.mark}%` }" />
          </div>
        </div>
      </div>
      <div>
        <div class="text-xs text-muted">Health</div>
        <div class="flex gap-1 pt-1">
          <span class="sr-only">{{ game.health }} of {{ FULL_HEALTH }}</span>
          <span
            v-for="heart in FULL_HEALTH"
            :key="heart"
            class="size-2.5 rounded-full border border-text"
            :class="{ 'bg-text': heart <= game.health }"
            aria-hidden="true"
          />
        </div>
      </div>
    </div>
    <div class="pointer-events-auto rounded-lg border border-border bg-surface">
      <QuietIconButton
        icon="close"
        label="Leave this journey"
        title="Leave this journey (it is saved)"
        @click="$emit('leave')"
      />
    </div>
  </div>
</template>

<style scoped>
.gauge {
  display: grid;
  grid-template-columns: 2.4rem 1.25rem minmax(0, 1fr);
  align-items: center;
  column-gap: 0.25rem;
}

@media (min-width: 640px) {
  .gauge {
    grid-template-columns: 1fr auto;
    row-gap: 0.3rem;
  }

  .gauge .meter {
    grid-column: 1 / -1;
  }
}

.meter {
  position: relative;
  height: 0.5rem;
  border-radius: var(--radius-sm);
  background: var(--surface-3);
  overflow: clip;
}

.meter span {
  position: absolute;
  inset: 0 auto 0 0;
  background: var(--text);
  transition: width var(--dur-slow) var(--ease);
}

.mark {
  position: absolute;
  inset: 0 auto;
  width: 2px;
  background: var(--accent);
}

.meter .spent {
  opacity: 0.35;
}

.meter .low {
  background: var(--danger);
}
</style>
