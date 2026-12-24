<script setup lang="ts">
/** A hand of cards: to look at, or, with `isPlayable`, each a button that plays it. */
import type { Card, ContestId } from '~/lib/turf-war/cards';
import type { Face } from '~/lib/turf-war/faces';
import TurfCard from './TurfCard.vue';

defineProps<{
  cards: readonly Card[];
  faces: ReadonlyMap<number, Face>;
  isPhotoPending: (speciesKey: number) => boolean;
  contest?: ContestId | undefined;
  isPlayable?: boolean;
}>();
const emit = defineEmits<{ play: [card: Card] }>();

/** A line under a card, such as what the food chain does to it. */
defineSlots<{ note?(props: { card: Card }): unknown }>();
</script>

<template>
  <ul class="hand" :class="{ 'is-playable': isPlayable }" aria-label="Your cards">
    <li v-for="card in cards" :key="card.speciesKey">
      <component
        :is="isPlayable ? 'button' : 'div'"
        :type="isPlayable ? 'button' : undefined"
        class="card-slot"
        @click="isPlayable && emit('play', card)"
      >
        <TurfCard
          :card="card"
          :face="faces.get(card.speciesKey)"
          :is-photo-pending="isPhotoPending(card.speciesKey)"
          :contest="contest"
        />
        <slot name="note" :card="card" />
      </component>
    </li>
  </ul>
</template>

<style scoped>
.hand {
  --columns: 2;
  --gap: 0.75rem;
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: var(--gap);
}

.hand > li {
  width: calc((100% - (var(--columns) - 1) * var(--gap)) / var(--columns));
}

@media (min-width: 640px) {
  .hand {
    --columns: 3;
  }
}

@media (min-width: 768px) {
  .hand {
    --columns: 4;
  }
}

.card-slot {
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100%;
  border-radius: var(--radius-lg);
  transition: transform var(--dur-fast) var(--ease);
}

.card-slot > :deep(.turf-card) {
  flex: 1;
}

/* Seven cards are a long scroll on a phone, so while playing they drop to what a choice needs. */
@media (max-width: 639px) {
  .is-playable :deep(.photo) {
    aspect-ratio: 2 / 1;
  }

  .is-playable :deep(.facts) {
    display: none;
  }
}

@media (hover: hover) {
  button.card-slot:hover {
    transform: translateY(-0.25rem);
  }

  button.card-slot:hover > :deep(.turf-card) {
    border-color: var(--accent);
  }
}
</style>
