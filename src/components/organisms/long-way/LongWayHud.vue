<script setup lang="ts">
/** The traveller's state over the globe: the date, how far there is to go, its energy and its wounds. */
import { computed } from 'vue';
import QuietIconButton from '~/components/molecules/QuietIconButton.vue';
import { pluralise } from '~/lib/format';
import { dateLabel } from '~/lib/long-way/calendar';
import { FULL_ENERGY, FULL_HEALTH } from '~/lib/long-way/game';
import { kmToGo } from '~/lib/long-way/score';
import type { Game, Journey } from '~/lib/long-way/types';

const props = defineProps<{ game: Game; journey: Journey; cost: number | null }>();
defineEmits<{ leave: [] }>();

const LOW_ENERGY = 25;

const energy = computed(() => Math.round(props.game.energy));
const isLow = computed(() => energy.value < LOW_ENERGY);
/** What the trip being looked at would leave. */
const after = computed(() => Math.max(0, props.game.energy - (props.cost ?? 0)));
const daysLeft = computed(() => Math.max(0, props.journey.deadlineDays - props.game.day));
const distance = computed(() => Math.round(kmToGo(props.journey, props.game.cell)).toLocaleString('en-GB'));
</script>

<template>
  <div class="pointer-events-none absolute inset-x-3 top-3 flex items-start justify-between gap-2">
    <div
      role="group"
      aria-label="How the journey stands"
      class="hud flex items-center gap-x-4 rounded-lg border border-border bg-surface px-3 py-2 sm:gap-x-6 sm:px-4"
    >
      <div>
        <div class="font-display text-lg leading-tight">{{ dateLabel(journey, game.day) }}</div>
        <div class="text-xs whitespace-nowrap text-muted tabular-nums">
          <span :class="{ 'text-danger': daysLeft < 15 }">{{ daysLeft }} {{ pluralise(daysLeft, 'day') }}</span
          >, {{ distance }} km left
        </div>
      </div>
      <div class="w-20 sm:w-32">
        <div class="flex justify-between text-xs text-muted">
          Energy <span class="tabular-nums" :class="{ 'text-danger': isLow }">{{ energy }}</span>
        </div>
        <div
          class="meter"
          role="meter"
          aria-label="Energy"
          :aria-valuenow="energy"
          :aria-valuemax="FULL_ENERGY"
          aria-valuemin="0"
        >
          <span class="spent" :class="{ low: isLow }" :style="{ width: `${energy}%` }" />
          <span class="left" :class="{ low: isLow }" :style="{ width: `${after}%` }" />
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
  background: var(--text);
  transition: width var(--dur-slow) var(--ease);
}

.meter .spent {
  opacity: 0.35;
}

.meter .low {
  background: var(--danger);
}
</style>
