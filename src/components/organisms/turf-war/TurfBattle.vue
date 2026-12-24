<script setup lang="ts">
/**
 * The battle, a round at a time. Each round shows what is fought over and which group of creature is waiting face
 * down; the viewer answers with a card, both turn over, and the next round waits for a tap.
 */
import { computed, nextTick, ref, useTemplateRef, watch } from 'vue';
import DotTag from '~/components/atoms/DotTag.vue';
import PathIcon from '~/components/atoms/PathIcon.vue';
import { FOOD_CHAIN_BONUS, playRound, ROUNDS, type Battle, type Round } from '~/lib/turf-war/battle';
import { CONTESTS, type Card } from '~/lib/turf-war/cards';
import type { Face } from '~/lib/turf-war/faces';
import { GROUPS } from '~/lib/turf-war/groups';
import TurfField from './TurfField.vue';
import TurfHand from './TurfHand.vue';
import TurfReveal from './TurfReveal.vue';

const props = defineProps<{
  battle: Battle;
  rounds: readonly Round[];
  /** The viewer's whole hand; none while watching a replay. */
  hand?: readonly Card[] | undefined;
  faces: ReadonlyMap<number, Face>;
  isPhotoPending: (speciesKey: number) => boolean;
}>();
const emit = defineEmits<{ answer: [card: Card]; next: []; finish: [] }>();

/** Whether the last round played is still face up. */
const isRevealing = ref(false);

const section = useTemplateRef('section');
const mainAction = useTemplateRef('mainAction');

/** Brings the round to the top as it changes, and moves focus on from the card or button that has just gone. */
watch(isRevealing, async () => {
  await nextTick();
  (mainAction.value ?? section.value)?.focus({ preventScroll: true });
  section.value?.scrollIntoView({ block: 'start' });
});

const isReplay = computed(() => props.hand === undefined);
const lastRound = computed(() => props.rounds.at(-1));
const isOver = computed(() => props.rounds.length === ROUNDS);
const shownIndex = computed(() => (isRevealing.value ? props.rounds.length - 1 : props.rounds.length));
const contest = computed(() => props.battle.contests[shownIndex.value]!);
const waiting = computed(() => props.battle.home.cards[shownIndex.value]!);
const waitingGroup = computed(() => GROUPS[waiting.value.group]);

const played = computed(() => new Set(props.battle.away.cards.map((card) => card.speciesKey)));
const left = computed(() => (props.hand ?? []).filter((card) => !played.value.has(card.speciesKey)));

const nextLabel = computed(() => (isOver.value ? 'See who won' : 'Next round'));

/** What the food chain would do to a card played now. */
function chainNote(card: Card): string {
  const { bonus } = playRound(contest.value, waiting.value, card);
  if (bonus === 'draw') return '';
  return bonus === 'away' ? `Food chain: +${FOOD_CHAIN_BONUS} to you` : `Food chain: +${FOOD_CHAIN_BONUS} to them`;
}

function answer(card: Card) {
  emit('answer', card);
  isRevealing.value = true;
}

function moveOn() {
  if (isOver.value) emit('finish');
  else isRevealing.value = false;
}

/** Turns over a replay's next round. */
function turnOver() {
  emit('next');
  isRevealing.value = true;
}
</script>

<template>
  <section ref="section" class="battle" tabindex="-1" aria-labelledby="battle-title">
    <h2 id="battle-title" class="text-center font-display text-2xl">{{ battle.home.town }} v {{ battle.away.town }}</h2>
    <TurfField
      class="mt-4"
      :contests="battle.contests"
      :rounds="rounds"
      :home-town="battle.home.town"
      :away-town="battle.away.town"
      :active-index="shownIndex"
    />

    <div v-if="isRevealing && lastRound" class="mt-6">
      <TurfReveal
        :key="rounds.length"
        :round="lastRound"
        :home-town="battle.home.town"
        :away-town="battle.away.town"
        :faces="faces"
        :is-photo-pending="isPhotoPending"
      />
      <p class="mt-5 text-center">
        <button ref="mainAction" type="button" class="primary-action" @click="moveOn">{{ nextLabel }}</button>
      </p>
    </div>

    <div v-else class="mt-6">
      <div class="face-down" role="status">
        <PathIcon :path="waitingGroup.icon" class="size-10 shrink-0 text-muted" />
        <p>
          <span class="block text-sm text-muted">Round {{ rounds.length + 1 }} of {{ ROUNDS }}</span>
          <span class="block font-display text-xl">{{ CONTESTS[contest].label }}: {{ CONTESTS[contest].rule }}</span>
          <span class="block text-sm text-muted">
            {{ battle.home.town }}’s card is face down. It’s a {{ waitingGroup.label.toLowerCase() }}.
          </span>
        </p>
      </div>
      <p v-if="isReplay" class="mt-5 text-center">
        <button ref="mainAction" type="button" class="primary-action" @click="turnOver">Turn the cards over</button>
      </p>
      <template v-else>
        <h3 class="mt-6 mb-3 text-lg">Play a card</h3>
        <TurfHand
          :cards="left"
          :faces="faces"
          :is-photo-pending="isPhotoPending"
          :contest="contest"
          is-playable
          @play="answer"
        >
          <template #note="{ card }">
            <span class="note"
              ><DotTag v-if="chainNote(card)">{{ chainNote(card) }}</DotTag></span
            >
          </template>
        </TurfHand>
      </template>
    </div>
  </section>
</template>

<style scoped>
/* Clear of the header, which stays at the top as the page scrolls. */
.battle {
  scroll-margin-top: calc(var(--header-height) + 2 * var(--header-gap));
}

/* Focused by script to keep the keyboard's place; it isn't a control. */
.battle:focus-visible {
  outline: none;
}

.face-down {
  display: flex;
  align-items: center;
  gap: 1rem;
  max-width: 34rem;
  margin: 0 auto;
  padding: 1rem;
  border: 1px dashed var(--border-strong);
  border-radius: var(--radius-lg);
  background: var(--surface);
}

.note {
  display: flex;
  justify-content: center;
  min-height: 1.25rem;
  margin-top: 0.375rem;
}
</style>
