<script setup lang="ts">
/** A name to judge, with the clock running down over it. */
import { onBeforeUnmount, onMounted, useTemplateRef } from 'vue';

const { name, secondsLeft, secondsAllowed } = defineProps<{
  name: string;
  /** Null when playing without the clock. */
  secondsLeft: number | null;
  secondsAllowed: number;
}>();
const emit = defineEmits<{ answer: [saysReal: boolean] }>();

/** The clock turns to the danger colour for its last seconds. */
const HURRY_SECONDS = 2;

const heading = useTemplateRef('heading');

/** The arrow keys answer, each on its button's side, wherever focus is but in a text box. */
function answerByKey(event: KeyboardEvent) {
  const isTyping = event.target instanceof Element && event.target.matches('input, textarea, select');
  const hasModifier = event.altKey || event.ctrlKey || event.metaKey || event.shiftKey;
  if (isTyping || hasModifier || event.repeat) return;
  if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
  event.preventDefault();
  emit('answer', event.key === 'ArrowRight');
}

onMounted(() => {
  // The last name's button has gone: focus moves to the new name, which also reads it out.
  heading.value?.focus({ preventScroll: true });
  window.addEventListener('keydown', answerByKey);
});
onBeforeUnmount(() => window.removeEventListener('keydown', answerByKey));
</script>

<template>
  <div class="question">
    <div class="clock" :class="{ hurry: secondsLeft !== null && secondsLeft <= HURRY_SECONDS }">
      <template v-if="secondsLeft !== null">
        <div class="track" aria-hidden="true">
          <div class="bar" :style="{ '--seconds': `${secondsAllowed}s` }"></div>
        </div>
        <span class="seconds" role="timer">{{ secondsLeft }}<span class="sr-only"> seconds left</span></span>
      </template>
    </div>
    <h2 ref="heading" class="name" tabindex="-1">{{ name }}</h2>
    <div class="answers">
      <button type="button" class="game-button" @click="$emit('answer', false)">
        <kbd aria-hidden="true">←</kbd> Ridiculous
      </button>
      <button type="button" class="game-button" @click="$emit('answer', true)">
        Real <kbd aria-hidden="true">→</kbd>
      </button>
    </div>
  </div>
</template>

<style scoped>
.clock {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  height: 1.5rem;
}

.track {
  flex: 1;
  height: 0.375rem;
  overflow: hidden;
  border-radius: var(--radius-sm);
  background: var(--surface-3);
}

.bar {
  height: 100%;
  background: var(--ramp-4);
  transform-origin: left;
  animation: run-down var(--seconds) linear forwards;
}

.hurry .bar {
  background: var(--danger);
}

@keyframes run-down {
  to {
    transform: scaleX(0);
  }
}

.seconds {
  min-width: 1ch;
  font-variant-numeric: tabular-nums;
  color: var(--text-muted);
}

.hurry .seconds {
  color: var(--danger);
}

/* Room for the longest names on two lines, so the buttons stay put from one name to the next. */
.name {
  display: grid;
  place-items: center;
  min-height: 9rem;
  font-size: clamp(2rem, 8vw, 3.25rem);
  line-height: 1.1;
  text-align: center;
  text-wrap: balance;
}

.name:focus-visible {
  outline: none;
}

.answers {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 0.75rem;
}

kbd {
  font-family: inherit;
  color: var(--text-subtle);
}

@media (pointer: coarse) {
  kbd {
    display: none;
  }
}

/* The number still counts down. */
@media (prefers-reduced-motion: reduce) {
  .track {
    visibility: hidden;
  }
}

:global([data-reduce-motion]) .track {
  visibility: hidden;
}
</style>
