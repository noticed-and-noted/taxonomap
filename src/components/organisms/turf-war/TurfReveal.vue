<script setup lang="ts">
/** A played round: both cards face up, their scores, and who took the turf. */
import { computed } from 'vue';
import { FOOD_CHAIN_BONUS, type Round } from '~/lib/turf-war/battle';
import { CONTESTS } from '~/lib/turf-war/cards';
import type { Face } from '~/lib/turf-war/faces';
import { GROUPS } from '~/lib/turf-war/groups';
import TurfCard from './TurfCard.vue';

const props = defineProps<{
  round: Round;
  homeTown: string;
  awayTown: string;
  faces: ReadonlyMap<number, Face>;
  isPhotoPending: (speciesKey: number) => boolean;
}>();

const sides = computed(() => {
  const { round, homeTown, awayTown } = props;
  return [
    { side: 'home' as const, town: homeTown, card: round.home, score: round.homeScore },
    { side: 'away' as const, town: awayTown, card: round.away, score: round.awayScore },
  ];
});

const verdict = computed(() => {
  const { winner } = props.round;
  if (winner === 'draw') return 'Nobody gives an inch';
  return `${winner === 'home' ? props.homeTown : props.awayTown} wins the round`;
});

/** What the food chain did, when it did anything: "Birds eat bugs: +15 for Whitby". */
const chainLine = computed(() => {
  const { bonus, home, away } = props.round;
  if (bonus === 'draw') return '';
  const hunter = bonus === 'home' ? home : away;
  const town = bonus === 'home' ? props.homeTown : props.awayTown;
  return `${GROUPS[hunter.group].beatsLine}: +${FOOD_CHAIN_BONUS} for ${town}`;
});
</script>

<template>
  <div>
    <div class="mb-4 text-center" role="status">
      <p class="text-sm text-muted">{{ CONTESTS[round.contest].label }}</p>
      <p class="font-display text-2xl">{{ verdict }}</p>
      <p v-if="chainLine" class="mt-1 text-sm text-muted">{{ chainLine }}</p>
    </div>
    <ul class="duel">
      <li v-for="{ side, town, card, score } in sides" :key="side" :class="[side, { won: round.winner === side }]">
        <p class="side-head">
          <span class="truncate">{{ town }}</span>
          <span class="total">{{ score }}</span>
        </p>
        <TurfCard
          :card="card"
          :face="faces.get(card.speciesKey)"
          :is-photo-pending="isPhotoPending(card.speciesKey)"
          :contest="round.contest"
        />
      </li>
    </ul>
  </div>
</template>

<style scoped>
.duel {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.75rem;
  max-width: 34rem;
  margin: 0 auto;
}

.duel > li {
  display: flex;
  flex-direction: column;
}

.duel > li > :deep(.turf-card) {
  flex: 1;
}

.duel > .home {
  animation: turn-over var(--dur-slow) var(--ease);
}

.side-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 0.5rem;
  margin-bottom: 0.375rem;
  color: var(--text-muted);
  font-size: 0.875rem;
}

.total {
  font-size: 1.75rem;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.won .side-head {
  color: var(--text);
}

.won > :deep(.turf-card) {
  border-color: var(--text);
}

@keyframes turn-over {
  from {
    transform: rotateY(90deg);
  }
}
</style>
