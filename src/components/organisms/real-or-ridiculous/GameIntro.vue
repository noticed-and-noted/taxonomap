<script setup lang="ts">
/** The way in: the two games, and whether to play against the clock. */
import ToggleSwitch from '~/components/atoms/ToggleSwitch.vue';
import { DAILY_NAMES, DAILY_SECONDS, type GameMode } from '~/lib/real-or-ridiculous/game';
import type { Progress } from '~/lib/real-or-ridiculous/progress';

const { progress } = defineProps<{ progress: Progress }>();
const isTimed = defineModel<boolean>('isTimed', { required: true });
defineEmits<{ play: [mode: GameMode] }>();

/** What the main button does, by how much of today's ten is done. */
function dailyLabel(): string {
  const answered = progress.outcomes.length;
  if (!answered) return 'Play today’s ten';
  return answered < DAILY_NAMES ? `Carry on from name ${answered + 1}` : 'See today’s result';
}
</script>

<template>
  <div class="intro">
    <p class="premise">The sarcastic fringehead is a real fish. Some of these names we made up. Tell us which.</p>
    <button type="button" class="game-button primary" @click="$emit('play', 'daily')">{{ dailyLabel() }}</button>
    <p class="detail">
      Ten names, the same ones for everyone, new every day.
      <template v-if="progress.streak > 1">You’ve played {{ progress.streak }} days in a row.</template>
    </p>
    <button type="button" class="game-button" @click="$emit('play', 'sudden-death')">Sudden death</button>
    <p class="detail">
      One mistake and it’s over.
      <template v-if="progress.best">Your best is {{ progress.best }} in a row.</template>
    </p>
    <div class="timing">
      <ToggleSwitch
        v-model="isTimed"
        label="Against the clock"
        :detail="`${DAILY_SECONDS} seconds a name. Turn it off to take as long as you like.`"
      />
    </div>
  </div>
</template>

<style scoped>
.intro {
  width: 100%;
  max-width: 24rem;
  margin: 0 auto;
}

.premise {
  margin-bottom: 1.5rem;
  color: var(--text-muted);
  text-align: center;
  text-wrap: balance;
}

.detail {
  margin: 0.5rem 0 1.25rem;
  font-size: 0.875rem;
  color: var(--text-muted);
  text-align: center;
}

.timing {
  padding-top: 0.5rem;
  border-top: 1px solid var(--border);
}
</style>
