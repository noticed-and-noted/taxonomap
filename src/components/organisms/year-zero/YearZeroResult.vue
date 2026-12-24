<script setup lang="ts">
/** The end of a day's Year Zero: the points, each round, the streak, and a result to paste that gives nothing away. */
import { computed, ref } from 'vue';
import { spreadLink } from '~/lib/year-zero/links';
import type { Round } from '~/lib/year-zero/daily';
import {
  FULL_POINTS,
  gradeOf,
  missInWords,
  pointsFor,
  resultText,
  totalPoints,
  type PlayedRound,
} from '~/lib/year-zero/scoring';

const props = defineProps<{
  game: number;
  rounds: readonly Round[];
  played: readonly PlayedRound[];
  streak: number;
  bestPoints: number;
}>();

const copyNote = ref('');
const text = computed(() =>
  resultText(props.game, props.played, `${window.location.origin}${window.location.pathname}`),
);
const lines = computed(() =>
  props.rounds.map((round, index) => ({ round, played: props.played[index]! })).filter((line) => line.played),
);

/** Copies the result for a chat. */
async function copy() {
  try {
    await navigator.clipboard.writeText(text.value);
    copyNote.value = 'Copied. Paste it anywhere.';
  } catch {
    copyNote.value = 'Couldn’t copy it. Select the text above instead.';
  }
}
</script>

<template>
  <div>
    <h2 id="year-zero-result" class="font-display text-2xl" tabindex="-1">Today’s result</h2>
    <p class="mt-1 font-display text-5xl tabular-nums">
      {{ totalPoints(played) }}<span class="text-2xl text-muted"> / {{ played.length * FULL_POINTS }}</span>
    </p>
    <ul class="mt-4 space-y-2 text-sm">
      <li v-for="line in lines" :key="line.round.puzzle.id">
        <span aria-hidden="true">{{ gradeOf(line.played).mark }}</span>
        <a :href="spreadLink(line.round.puzzle, line.round.stopYear)" class="underline hover:text-accent">{{
          line.round.puzzle.commonName
        }}</a>, {{ line.round.stopYear }}. {{ missInWords(line.played) || 'Spot on' }},
        {{ pointsFor(line.played) }} points
      </li>
    </ul>
    <p class="mt-4 text-sm text-muted tabular-nums">
      Streak: {{ streak }} {{ streak === 1 ? 'day' : 'days' }}. Best: {{ bestPoints }} points. You can miss a day and
      keep your streak.
    </p>
    <pre class="mt-4 rounded-md border border-border bg-surface-2 p-3 font-sans text-sm whitespace-pre-wrap">{{
      text
    }}</pre>
    <button
      type="button"
      class="mt-3 min-h-11 w-full rounded-md bg-accent px-4 font-medium text-accent-contrast"
      @click="copy"
    >
      Copy result
    </button>
    <p class="mt-2 text-sm text-muted" role="status">{{ copyNote }}</p>
    <p class="mt-2 text-sm text-muted">Three new species arrive at midnight.</p>
  </div>
</template>
