<script setup lang="ts">
/** Real or Ridiculous: call each species name real or made up before the time runs out. */
import { computed } from 'vue';

import GameIntro from '~/components/organisms/real-or-ridiculous/GameIntro.vue';
import GameQuestion from '~/components/organisms/real-or-ridiculous/GameQuestion.vue';
import GameResult from '~/components/organisms/real-or-ridiculous/GameResult.vue';
import GameReveal from '~/components/organisms/real-or-ridiculous/GameReveal.vue';
import { useNameGame } from '~/composables/useNameGame';
import { useRememberedChoice } from '~/composables/useRememberedChoice';
import { DAILY_NAMES } from '~/lib/real-or-ridiculous/game';
import { rememberedChoice } from '~/stores/remembered-choice';

const clockChoice = useRememberedChoice(rememberedChoice('real-or-ridiculous-clock', { on: true, off: true }), 'on');
const isTimed = computed({
  get: () => clockChoice.value === 'on',
  set: (isOn) => (clockChoice.value = isOn ? 'on' : 'off'),
});

const game = useNameGame(() => isTimed.value);
const { phase, mode, progress, bestBefore, card, outcomes, photos, isOver, secondsLeft, secondsForName } = game;

/** Which name this is, counting from one. */
const nameNumber = computed(() => outcomes.value.length + (phase.value === 'question' ? 1 : 0));
const progressLine = computed(() =>
  mode.value === 'daily' ? `Name ${nameNumber.value} of ${DAILY_NAMES}` : `Sudden death, name ${nameNumber.value}`,
);
</script>

<template>
  <div>
    <GameIntro v-if="phase === 'intro'" v-model:is-timed="isTimed" :progress="progress" @play="game.play" />
    <GameResult
      v-else-if="phase === 'result'"
      :mode="mode"
      :puzzle="progress.puzzle"
      :outcomes="outcomes"
      :last-card="card!"
      :best="progress.best"
      :is-new-best="progress.best > bestBefore"
      :streak="progress.streak"
      @play="game.play"
    />
    <template v-else-if="card">
      <p class="progress">{{ progressLine }}</p>
      <GameQuestion
        v-if="phase === 'question'"
        :key="card.name"
        :name="card.name"
        :seconds-left="secondsLeft"
        :seconds-allowed="secondsForName"
        @answer="game.answer"
      />
      <GameReveal
        v-else
        :key="`${card.name} revealed`"
        :card="card"
        :outcome="outcomes.at(-1)!"
        :photo="photos.get(card.name)"
        :is-over="isOver"
        @next="game.goOn"
      />
    </template>
  </div>
</template>

<style scoped>
.progress {
  margin-bottom: 0.75rem;
  font-size: 0.875rem;
  color: var(--text-subtle);
  text-align: center;
  font-variant-numeric: tabular-nums;
}
</style>

<style>
/* The game's buttons, shared by its screens: 48 px tall, the main choice filled in accent. */
.game-button {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
  width: 100%;
  min-height: 3rem;
  padding: 0 1rem;
  border: 1px solid var(--border-strong);
  border-radius: var(--radius);
  background: var(--surface);
  font-weight: 500;
  transition: background-color var(--dur-fast) var(--ease);
}

.game-button:hover {
  background: var(--surface-3);
}

.game-button.primary {
  border-color: transparent;
  background: var(--accent);
  color: var(--accent-contrast);
}

.game-button.primary:hover {
  background: var(--accent-hover);
}
</style>
