<script setup lang="ts">
/** Turf War: a town's recorded wildlife, as a hand of cards, against another town's. See src/lib/turf-war. */
import { computed, watch } from 'vue';
import InlineAlert from '~/components/molecules/InlineAlert.vue';
import TurfBattle from '~/components/organisms/turf-war/TurfBattle.vue';
import TurfCredits from '~/components/organisms/turf-war/TurfCredits.vue';
import TurfHand from '~/components/organisms/turf-war/TurfHand.vue';
import TurfLineup from '~/components/organisms/turf-war/TurfLineup.vue';
import TurfResult from '~/components/organisms/turf-war/TurfResult.vue';
import TurfRules from '~/components/organisms/turf-war/TurfRules.vue';
import TurfShare from '~/components/organisms/turf-war/TurfShare.vue';
import TurfTownPicker from '~/components/organisms/turf-war/TurfTownPicker.vue';
import { useCardFaces } from '~/composables/useCardFaces';
import { useTurfWar } from '~/composables/useTurfWar';
import type { Card } from '~/lib/turf-war/cards';
import { challengeWords } from '~/lib/turf-war/words';

const {
  phase,
  hand,
  loading,
  error,
  isLinkBroken,
  isTooEmpty,
  challenge,
  battle,
  rounds,
  score,
  fragment,
  answer,
  pickTown,
  fightRival,
  sendLineup,
  showNext,
  reset,
} = useTurfWar();
const { faces, isPhotoPending, load } = useCardFaces();

const keysOf = (cards: readonly Card[] | undefined) => (cards ?? []).map((card) => card.speciesKey);
const handKeys = computed(() => keysOf(hand.value?.cards));
// The replayed side's cards too; an opponent's are named before they turn over, so the turn isn't held up.
const battleKeys = computed(() => [...keysOf(challenge.value?.home.cards), ...keysOf(battle.value?.away.cards)]);
// Nothing is looked up while a hand is dealt or a town picked: GBIF turns away too many requests at once.
const isQuiet = computed(() => loading.value || phase.value === 'town');
watch([handKeys, battleKeys, isQuiet], () => {
  if (!isQuiet.value) void load([...new Set([...handKeys.value, ...battleKeys.value])]);
});

/** Species face up so far: crediting a card still face down would give it away. */
const creditedKeys = computed(() => [
  ...new Set([...handKeys.value, ...rounds.value.flatMap((round) => keysOf([round.home, round.away]))]),
]);

// Each step starts at its top, wherever the last one was scrolled to.
watch(phase, () => window.scrollTo({ top: 0 }));

const isChallenged = computed(() => phase.value === 'town' && challenge.value !== null);
</script>

<template>
  <div class="grid gap-6">
    <header class="text-center">
      <h1 class="font-display text-4xl">Turf War</h1>
      <p v-if="isChallenged" class="mt-2 text-lg" role="status">
        <strong>{{ challenge?.home.town }}</strong> has picked a fight. Choose a town to defend.
      </p>
      <p v-else-if="phase === 'town'" class="mt-2 text-muted">
        Your town’s wildlife against a friend’s, card by card. Every creature was really recorded there.
      </p>
    </header>

    <InlineAlert v-if="isLinkBroken" kind="not-found">
      That challenge link is damaged or out of date. Ask for it again, or start a fight of your own.
    </InlineAlert>
    <InlineAlert v-if="isTooEmpty" kind="not-found">
      Too little wildlife has been recorded around there to raise an army. Try a bigger town nearby.
    </InlineAlert>
    <InlineAlert v-if="error" kind="not-found">GBIF didn’t answer. Wait a moment, then try again.</InlineAlert>

    <TurfTownPicker v-if="phase === 'town'" :is-dealing="loading" @pick="pickTown" />

    <section v-else-if="phase === 'hand' && hand" aria-labelledby="hand-title">
      <h2 id="hand-title" class="text-center font-display text-2xl">Today’s hand for {{ hand.town.name }}</h2>
      <p class="mt-1 text-center text-sm text-muted">Recorded within {{ hand.radiusKm }} km of the centre</p>
      <div class="mt-4 flex flex-wrap justify-center gap-2">
        <button type="button" class="primary-action" @click="phase = 'lineup'">Challenge a friend</button>
        <button type="button" class="row-action" :disabled="loading" @click="fightRival">
          {{ loading ? 'Finding a rival…' : 'Fight a rival town now' }}
        </button>
        <button type="button" class="row-action" @click="phase = 'town'">Change town</button>
      </div>
      <TurfHand class="mt-6" :cards="hand.cards" :faces="faces" :is-photo-pending="isPhotoPending" />
    </section>

    <TurfLineup
      v-else-if="phase === 'lineup' && hand"
      :cards="hand.cards"
      :contests="hand.contests"
      :faces="faces"
      :is-photo-pending="isPhotoPending"
      @send="sendLineup"
    />

    <section v-else-if="phase === 'sent' && hand" class="text-center" aria-labelledby="sent-title">
      <h2 id="sent-title" class="font-display text-2xl">Your line-up is locked in</h2>
      <p class="mx-auto mt-1 max-w-xl text-sm text-muted">
        The link holds your town’s name and your five cards. When your friend has fought back, they can send you the
        result to watch.
      </p>
      <TurfShare
        class="mt-4 text-left"
        action="Send the challenge"
        :words="challengeWords(hand.town.name)"
        :fragment="fragment"
      />
      <button type="button" class="row-action mt-4" @click="reset('hand')">Back to my hand</button>
    </section>

    <TurfBattle
      v-else-if="(phase === 'battle' || phase === 'replay') && battle"
      :battle="battle"
      :rounds="rounds"
      :hand="phase === 'battle' ? hand?.cards : undefined"
      :faces="faces"
      :is-photo-pending="isPhotoPending"
      @answer="answer"
      @next="showNext"
      @finish="phase = 'result'"
    />

    <TurfResult
      v-else-if="phase === 'result' && battle"
      :battle="battle"
      :rounds="rounds"
      :score="score"
      :fragment="fragment"
      :faces="faces"
    >
      <template #actions>
        <button type="button" class="primary-action" @click="reset('lineup')">
          {{ hand ? 'Challenge a friend' : 'Play my town' }}
        </button>
        <button v-if="hand" type="button" class="row-action" :disabled="loading" @click="fightRival">
          {{ loading ? 'Finding a rival…' : 'Fight a rival town' }}
        </button>
      </template>
    </TurfResult>

    <TurfRules />
    <TurfCredits :faces="faces" :species-keys="creditedKeys" />
  </div>
</template>

<style scoped>
/* Used by every step's component, so the main button looks the same throughout. */
:deep(.primary-action) {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  min-height: 2.75rem;
  padding: 0 1.25rem;
  border-radius: var(--radius);
  background: var(--accent);
  color: var(--accent-contrast);
  font-size: 0.875rem;
  font-weight: 500;
  transition: background-color var(--dur-fast) var(--ease);
}

:deep(.primary-action:hover) {
  background: var(--accent-hover);
}

:deep(.row-action) {
  min-height: 2.75rem;
  font-size: 0.875rem;
}
</style>
