<script setup lang="ts">
/** How the game went, and the words to boast (or confess) with. */
import { computed, onMounted, useTemplateRef } from 'vue';

import UiIcon from '~/components/atoms/UiIcon.vue';
import { useTimedNotice } from '~/composables/useTimedNotice';
import {
  DAILY_NAMES,
  dailyShareText,
  rankFor,
  scoreOf,
  suddenDeathShareText,
  type GameMode,
  type NameCard,
  type Outcome,
} from '~/lib/real-or-ridiculous/game';
import { shareText, type TextShareResult } from '~/lib/share/text';

const { mode, puzzle, outcomes, lastCard } = defineProps<{
  mode: GameMode;
  puzzle: number;
  outcomes: readonly Outcome[];
  /** The last name asked, which ended a game of Sudden death. */
  lastCard: NameCard;
  best: number;
  isNewBest: boolean;
  streak: number;
}>();
defineEmits<{ play: [mode: GameMode] }>();

const NOTICE_MS = 3000;
const SHARE_NOTICES: Record<TextShareResult, string> = {
  shared: '',
  copied: 'Copied. Paste it somewhere it will cause an argument.',
  failed: 'That didn’t copy. You can select the text above instead.',
};

const { notice, announce } = useTimedNotice(NOTICE_MS);
const heading = useTemplateRef('heading');

const score = computed(() => scoreOf(outcomes));
const rank = computed(() => rankFor(score.value));
const isDaily = computed(() => mode === 'daily');

const message = computed(() => {
  const link = window.location.origin + window.location.pathname;
  if (isDaily.value) return dailyShareText(puzzle, outcomes, link);

  const lastOutcome = outcomes.at(-1)!;
  const mistake = lastOutcome === 'right' ? null : { card: lastCard, outcome: lastOutcome };
  return suddenDeathShareText(score.value, mistake, link);
});

const share = async () => announce(SHARE_NOTICES[await shareText(message.value)]);

onMounted(() => heading.value?.focus({ preventScroll: true }));
</script>

<template>
  <div class="result">
    <h2 ref="heading" class="score" tabindex="-1">
      {{ isDaily ? `${score} out of ${DAILY_NAMES}` : `${score} in a row` }}
    </h2>
    <p v-if="isDaily" class="remark">
      You are a <strong>{{ rank.title.toLowerCase() }}</strong>. That’s a real one. {{ rank.remark }}
    </p>
    <p v-else class="remark">{{ isNewBest ? 'Your best yet.' : `Your best is ${best}.` }}</p>
    <p v-if="isDaily && streak > 1" class="remark">{{ streak }} days in a row.</p>

    <p class="message">{{ message }}</p>

    <button type="button" class="game-button primary" @click="share"><UiIcon name="share" /> Share</button>
    <p class="notice" role="status">{{ notice }}</p>
    <button type="button" class="game-button" @click="$emit('play', 'sudden-death')">
      {{ isDaily ? 'Play sudden death' : 'Try again' }}
    </button>
    <button v-if="!isDaily" type="button" class="game-button" @click="$emit('play', 'daily')">Today’s ten</button>
    <p v-else class="remark">Ten new names at midnight.</p>
  </div>
</template>

<style scoped>
.result {
  display: grid;
  gap: 0.75rem;
  max-width: 26rem;
  margin: 0 auto;
  text-align: center;
}

.score {
  font-size: clamp(2.5rem, 10vw, 3.5rem);
  line-height: 1.1;
}

.score:focus-visible {
  outline: none;
}

.remark {
  color: var(--text-muted);
}

.remark strong {
  font-weight: 500;
  color: var(--text);
}

.message {
  padding: 1rem;
  border: 1px solid var(--border);
  border-radius: var(--radius-lg);
  background: var(--surface);
  font-size: 0.875rem;
  line-height: 1.6;
  text-align: left;
  white-space: pre-line;
  overflow-wrap: anywhere;
}

.notice {
  min-height: 1.25rem;
  font-size: 0.875rem;
  color: var(--text-muted);
}
</style>
