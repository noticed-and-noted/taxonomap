<script setup lang="ts">
/** The year picker for a Year Zero guess: a slider for the distance, buttons for the last year or two. */
import QuietIconButton from '~/components/molecules/QuietIconButton.vue';
import { FIRST_GUESS_YEAR, LAST_YEAR } from '~/lib/year-zero/puzzles';

const year = defineModel<number>({ required: true });
const emit = defineEmits<{ submit: [] }>();

/** Moves the guess a year, within the slider's ends. */
function nudge(step: number) {
  year.value = Math.min(LAST_YEAR, Math.max(FIRST_GUESS_YEAR, year.value + step));
}
</script>

<template>
  <form @submit.prevent="emit('submit')">
    <label for="year-zero-guess" class="text-sm text-muted">Which year did it stop on?</label>
    <p class="font-display text-5xl tabular-nums" aria-hidden="true">{{ year }}</p>
    <div class="mt-2 flex items-center gap-1">
      <QuietIconButton icon="chevron-left" label="A year earlier" @click="nudge(-1)" />
      <input
        id="year-zero-guess"
        v-model.number="year"
        type="range"
        class="year-slider"
        :min="FIRST_GUESS_YEAR"
        :max="LAST_YEAR"
      />
      <QuietIconButton icon="chevron-right" label="A year later" @click="nudge(1)" />
    </div>
    <p class="flex justify-between px-10 text-xs text-subtle tabular-nums" aria-hidden="true">
      <span>{{ FIRST_GUESS_YEAR }}</span><span>{{ LAST_YEAR }}</span>
    </p>
    <button
      type="submit"
      class="mt-4 min-h-11 w-full rounded-md bg-accent px-4 font-medium text-accent-contrast tabular-nums"
    >
      Guess {{ year }}
    </button>
  </form>
</template>

<style scoped>
.year-slider {
  flex: 1;
  min-width: 0;
  min-height: 2.75rem;
  accent-color: var(--accent);
  cursor: pointer;
}
</style>
