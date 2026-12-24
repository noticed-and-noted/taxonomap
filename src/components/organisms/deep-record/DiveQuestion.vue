<script setup lang="ts">
/** A question: the clock, the answer box, and what was wrong with the last answer. */
import { computed, onMounted, ref, useTemplateRef } from 'vue';
import { SECONDS_PER_QUESTION } from '~/composables/useDeepDive';
import type { Verdict } from '~/lib/deep-record/matching';
import type { Question } from '~/lib/deep-record/questions';

const { question, isUntimed, secondsLeft, submit } = defineProps<{
  question: Question;
  isUntimed: boolean;
  secondsLeft: number;
  submit: () => Verdict;
}>();
const emit = defineEmits<{ skip: [] }>();
const draft = defineModel<string>({ required: true });

/** From here the clock turns to the warning colour. */
const HURRY_SECONDS = 10;

const feedback = ref('');
const input = useTemplateRef('input');
const isHurried = computed(() => secondsLeft <= HURRY_SECONDS);
const clockWidth = computed(() => `${(secondsLeft / SECONDS_PER_QUESTION) * 100}%`);

/** What to tell the player about an answer that didn't count. */
function explain(verdict: Verdict, typed: string): string {
  if (verdict.kind === 'ambiguous') return `Which “${typed}”? Give its full name.`;
  if (verdict.kind === 'stray') return `${verdict.name} has records here, but as a stray, pet or mistake. Try another.`;
  return `“${typed}” isn’t on the list. Try another.`;
}

function onSubmit() {
  const typed = draft.value.trim();
  if (!typed) return;
  const verdict = submit();
  if (verdict.kind === 'match') return;
  feedback.value = explain(verdict, typed);
  input.value?.select();
}

onMounted(() => input.value?.focus());
</script>

<template>
  <form @submit.prevent="onSubmit">
    <div v-if="!isUntimed" class="mb-4 flex items-center gap-3">
      <span class="clock" aria-hidden="true">
        <span class="clock-fill" :class="{ hurried: isHurried }" :style="{ width: clockWidth }"></span>
      </span>
      <span role="timer" class="w-10 text-right text-sm tabular-nums" :class="isHurried ? 'text-danger' : 'text-muted'">
        {{ Math.ceil(secondsLeft) }} s
      </span>
    </div>

    <h2 class="font-display text-2xl">
      <label for="dive-answer">Name {{ question.prompt }}</label>
    </h2>
    <p v-if="question.hint" id="dive-hint" class="mt-1 text-sm text-muted">{{ question.hint }}</p>

    <div class="mt-4 flex gap-2">
      <input
        id="dive-answer"
        ref="input"
        v-model="draft"
        type="text"
        class="min-h-11 w-full min-w-0 rounded-md border border-border-strong bg-surface-2 px-3"
        autocomplete="off"
        autocorrect="off"
        autocapitalize="none"
        spellcheck="false"
        enterkeyhint="go"
        :aria-describedby="question.hint ? 'dive-hint' : undefined"
      />
      <button type="submit" class="min-h-11 rounded-md bg-accent px-5 font-medium text-accent-contrast">Dive</button>
    </div>
    <p role="status" class="mt-2 min-h-6 text-sm text-muted">{{ feedback }}</p>
    <button type="button" class="row-action mt-2 text-sm" @click="emit('skip')">Skip this question</button>
  </form>
</template>

<style scoped>
.clock {
  flex: 1;
  height: 0.375rem;
  overflow: hidden;
  border-radius: var(--radius-sm);
  background: var(--surface-3);
}

.clock-fill {
  display: block;
  height: 100%;
  background: var(--accent);
}

.clock-fill.hurried {
  background: var(--danger);
}
</style>
