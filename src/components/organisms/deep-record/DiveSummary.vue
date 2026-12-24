<script setup lang="ts">
/** The finished dive: its depth, each answer, the streak, and a result to share. */
import { useStore } from '@nanostores/vue';
import { computed } from 'vue';
import UiIcon from '~/components/atoms/UiIcon.vue';
import { useTimedNotice } from '~/composables/useTimedNotice';
import { DEEPEST_M, zoneAt } from '~/lib/deep-record/depth';
import { shareText, totalDepth, type Dive } from '~/lib/deep-record/dive';
import { recordsLink } from '~/lib/deep-record/map-link';
import type { Question } from '~/lib/deep-record/questions';
import { capitalise, full, pluralise } from '~/lib/format';
import { $diveHistory } from '~/stores/deep-record';

const { dive, questions } = defineProps<{ dive: Dive; questions: readonly Question[] }>();

const NOTICE_MS = 4000;

const history = useStore($diveHistory);
const depth = computed(() => totalDepth(dive.results));
const { notice, announce } = useTimedNotice(NOTICE_MS);

/** Copies the result, or says how else to share it where the browser won't allow that. */
async function copyResult() {
  const text = shareText(dive, window.location.origin + window.location.pathname);
  try {
    await navigator.clipboard.writeText(text);
    announce('Copied. Paste it anywhere.');
  } catch {
    // Clipboard blocked (permissions, or a page without HTTPS).
    announce('Your browser blocked copying. Take a screenshot instead.');
  }
}
</script>

<template>
  <div>
    <h2 class="font-display text-3xl">You dived {{ full(depth) }} m</h2>
    <p class="mt-1 text-muted">{{ zoneAt(depth) }}, of a possible {{ full(DEEPEST_M) }}&nbsp;m.</p>

    <ol class="mt-4">
      <li v-for="(result, index) in dive.results" :key="result.questionId" class="result">
        <span class="min-w-0 flex-1">
          <span class="block text-sm text-subtle">{{ capitalise(questions[index]!.prompt) }}</span>
          <a v-if="result.answer" class="underline" :href="recordsLink(result.answer.key, questions[index]!)">
            {{ result.answer.name }}
          </a>
          <span v-else class="text-muted">No answer</span>
        </span>
        <span class="shrink-0 tabular-nums">{{ full(result.depth) }} m</span>
      </li>
    </ol>

    <p v-if="history" class="mt-4 text-sm text-muted">
      Streak: {{ history.streak }} {{ pluralise(history.streak, 'dive') }}. Deepest dive: {{ full(history.deepest) }} m.
    </p>
    <button
      type="button"
      class="mt-4 inline-flex min-h-11 items-center gap-2 rounded-md bg-accent px-5 font-medium text-accent-contrast"
      @click="copyResult"
    >
      <UiIcon name="share" />
      Copy result
    </button>
    <p role="status" class="mt-2 min-h-6 text-sm text-muted">{{ notice }}</p>
    <p class="text-sm text-subtle">The next dive opens at midnight. Miss a day and your streak still holds.</p>
  </div>
</template>

<style scoped>
.result {
  display: flex;
  align-items: center;
  gap: 1rem;
  padding-block: 0.625rem;
  border-top: 1px solid var(--border);
}
</style>
