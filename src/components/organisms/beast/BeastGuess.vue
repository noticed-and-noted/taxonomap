<script setup lang="ts">
/** The guess before a beast hatches: three animals from the same day, one of them the player's, and clues to it. */
import { computed, ref } from 'vue';
import type { Draw } from '~/lib/beast/draw';
import { full, MONTH_NAMES, pluralise } from '~/lib/format';

const props = defineProps<{ draw: Draw }>();
const emit = defineEmits<{ miss: []; reveal: [guesses: number | null] }>();

const missedKeys = ref<number[]>([]);

const clue = computed(() => {
  const { records, peakMonth } = props.draw.beast;
  return `It has ${full(records)} ${pluralise(records, 'record')} worldwide, and is recorded most in ${MONTH_NAMES[peakMonth - 1]}.`;
});

function guess(key: number) {
  if (key === props.draw.beast.key) {
    emit('reveal', missedKeys.value.length + 1);
    return;
  }
  missedKeys.value.push(key);
  emit('miss');
}
</script>

<template>
  <div>
    <p class="text-center text-muted">{{ clue }}</p>
    <ul class="mt-5 grid gap-2">
      <li v-for="option in draw.options" :key="option.key">
        <button
          type="button"
          class="option"
          :class="{ 'is-missed': missedKeys.includes(option.key) }"
          :disabled="missedKeys.includes(option.key)"
          @click="guess(option.key)"
        >
          <span :class="option.isScientific ? 'sci-name' : 'font-display'">{{ option.name }}</span>
          <span v-if="missedKeys.includes(option.key)" class="text-xs">Not this one</span>
        </button>
      </li>
    </ul>
    <p class="mt-2 text-center text-sm text-muted" role="status">
      {{ missedKeys.length ? 'The egg is cracking. Try again.' : '' }}
    </p>
    <button type="button" class="tour-btn quiet mx-auto mt-2 flex" @click="emit('reveal', null)">Just show me</button>
  </div>
</template>

<style scoped>
.option {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  width: 100%;
  min-height: 3.25rem;
  padding: 0.5rem 1rem;
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-lg);
  background: var(--surface);
  font-size: 1.0625rem;
  text-align: left;
  transition: background var(--dur-fast) var(--ease);
}
.option:not(:disabled):hover {
  background: var(--surface-3);
}
.option.is-missed {
  border-color: var(--border);
  background: transparent;
  color: var(--text-subtle);
}
.option.is-missed > :first-child {
  text-decoration: line-through;
}
</style>
