<script setup lang="ts">
/**
 * Sets the five cards a challenge is sent with: the next empty round is always the one being filled, tapping a card
 * puts it there, and tapping a filled round takes its card back.
 */
import { computed, ref } from 'vue';
import UiIcon from '~/components/atoms/UiIcon.vue';
import { CONTESTS, type Card, type ContestId } from '~/lib/turf-war/cards';
import { type Face, faceName } from '~/lib/turf-war/faces';
import TurfHand from './TurfHand.vue';

const props = defineProps<{
  cards: readonly Card[];
  contests: readonly ContestId[];
  faces: ReadonlyMap<number, Face>;
  isPhotoPending: (speciesKey: number) => boolean;
}>();
const emit = defineEmits<{ send: [cards: Card[]] }>();

const slots = ref<(Card | null)[]>(props.contests.map(() => null));

const activeIndex = computed(() => slots.value.indexOf(null));
const isFull = computed(() => activeIndex.value === -1);
const activeContest = computed(() => props.contests[activeIndex.value]);
const left = computed(() => props.cards.filter((card) => !slots.value.some((slot) => isSame(slot, card))));

/** Whether a round holds this card (by species, as a ref wraps what it holds). */
function isSame(slot: Card | null, card: Card): boolean {
  return slot?.speciesKey === card.speciesKey;
}

function place(card: Card) {
  if (!isFull.value) slots.value[activeIndex.value] = card;
}

function takeBack(index: number) {
  slots.value[index] = null;
}

function send() {
  emit(
    'send',
    slots.value.filter((slot) => slot !== null),
  );
}

const nameOf = (card: Card) => faceName(props.faces.get(card.speciesKey));
</script>

<template>
  <section aria-labelledby="lineup-title">
    <h2 id="lineup-title" class="font-display text-2xl">Set your line-up</h2>
    <p class="mt-1 text-sm text-muted">
      One card for each round. Your friend sees only which kind of creature is waiting, so hide your best where they
      won’t expect it.
    </p>

    <ol class="mt-4 grid gap-1.5">
      <li v-for="(contest, index) in contests" :key="contest">
        <button
          type="button"
          class="round-slot"
          :class="{ active: index === activeIndex }"
          :disabled="!slots[index]"
          @click="takeBack(index)"
        >
          <span class="text-subtle">{{ index + 1 }}</span>
          <span class="min-w-0">
            <span class="block font-medium">{{ CONTESTS[contest].label }}</span>
            <span class="rule">{{ CONTESTS[contest].rule }}</span>
          </span>
          <template v-if="slots[index]">
            <span class="min-w-0 truncate text-right">{{ nameOf(slots[index]!) }}</span>
            <span class="font-semibold tabular-nums">{{ slots[index]!.scores[contest] }}</span>
            <UiIcon name="close" size="1rem" />
            <span class="sr-only">Take it back</span>
          </template>
          <span v-else class="col-span-3 text-right text-xs text-muted">
            {{ index === activeIndex ? 'Pick a card below' : 'Empty' }}
          </span>
        </button>
      </li>
    </ol>

    <div class="mt-4 flex justify-center">
      <button v-if="isFull" type="button" class="primary-action" @click="send">Lock it in</button>
    </div>

    <TurfHand
      class="mt-4"
      :cards="left"
      :faces="faces"
      :is-photo-pending="isPhotoPending"
      :contest="activeContest"
      :is-playable="!isFull"
      @play="place"
    />
  </section>
</template>

<style scoped>
.round-slot {
  display: grid;
  grid-template-columns: 1rem minmax(8.5rem, 1fr) minmax(0, 1.5fr) 1.75rem 1rem;
  align-items: center;
  gap: 0.75rem;
  width: 100%;
  min-height: 3rem;
  padding: 0.375rem 0.75rem;
  border: 1px solid var(--border);
  border-radius: var(--radius-lg);
  background: var(--surface);
  font-size: 0.875rem;
  text-align: left;
}

.rule {
  display: block;
  color: var(--text-muted);
  font-size: 0.75rem;
}

/* A filled round keeps only its name on phones, leaving the card's name room. */
@media (max-width: 639px) {
  .round-slot:not(:disabled) {
    grid-template-columns: 1rem 5.5rem minmax(0, 1fr) 1.75rem 1rem;
  }

  .round-slot:not(:disabled) .rule {
    display: none;
  }
}

.round-slot.active {
  border-color: var(--accent);
  background: var(--accent-soft);
}

.round-slot:not(:disabled):hover {
  background: var(--surface-2);
}
</style>
