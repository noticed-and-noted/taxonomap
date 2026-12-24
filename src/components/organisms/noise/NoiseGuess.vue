<script setup lang="ts">
/** The noise and the four answers. The recording's page names the animal, so only its credit shows until the guess. */
import { computed, ref } from 'vue';
import SoundPlayer from '~/components/molecules/SoundPlayer.vue';
import type { UsableSound } from '~/lib/gbif/licence';
import type { Noise } from '~/lib/noise/types';

const props = defineProps<{
  noise: Noise;
  answers: string[];
  /** The answer picked; null until then. */
  answer: string | null;
}>();
const emit = defineEmits<{ guess: [name: string] }>();

const hasFailed = ref(false);

const sound = computed<UsableSound>(() => {
  const { url, licence, creator, observationUrl, startSeconds } = props.noise.recording;
  return {
    // A media fragment: the browser starts here, past the wait for the animal to speak up.
    url: `${url}#t=${startSeconds}`,
    licence,
    ...(creator && { creator }),
    ...(props.answer && { observationUrl }),
  };
});

/** How an answer is drawn once one is picked: the right one, the wrong one picked, or neither. */
function outcomeOf(name: string): 'right' | 'wrong' | undefined {
  if (!props.answer) return undefined;
  if (name === props.noise.name) return 'right';
  return name === props.answer ? 'wrong' : undefined;
}
</script>

<template>
  <section aria-labelledby="noise-question">
    <h2 id="noise-question" class="font-display text-2xl">What on earth was that?</h2>
    <SoundPlayer v-if="!hasFailed || answer" :sound="sound" class="mt-4" @failed="hasFailed = true" />
    <p v-else class="mt-4 text-sm text-muted">
      No noise, then. You could still guess, which is roughly what everyone else is doing.
    </p>
    <ul class="mt-5 grid gap-2 sm:grid-cols-2">
      <li v-for="name in answers" :key="name">
        <button
          type="button"
          class="answer"
          :data-outcome="outcomeOf(name)"
          :disabled="answer !== null"
          @click="emit('guess', name)"
        >
          {{ name }}
          <span v-if="outcomeOf(name) === 'right'" class="verdict">It was this</span>
          <span v-else-if="outcomeOf(name) === 'wrong'" class="verdict">You said this</span>
        </button>
      </li>
    </ul>
  </section>
</template>

<style scoped>
.answer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  width: 100%;
  min-height: 3rem;
  padding: 0.5rem 0.875rem;
  border: 1px solid var(--border-strong);
  border-radius: var(--radius);
  background: var(--surface);
  color: var(--text);
  text-align: left;
  transition: background-color var(--dur-fast) var(--ease);
}
.answer:enabled:hover {
  background: var(--surface-3);
}
.answer:focus-visible {
  outline: 2px solid var(--focus);
  outline-offset: 2px;
}
.answer:disabled {
  color: var(--text-muted);
}
.answer[data-outcome='right'] {
  border-color: var(--accent);
  background: var(--accent-soft);
  color: var(--text);
}
.answer[data-outcome='wrong'] {
  border-style: dashed;
}
.verdict {
  flex: none;
  font-size: 0.75rem;
  color: var(--text-muted);
}
</style>
