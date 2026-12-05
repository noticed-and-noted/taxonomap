<script setup lang="ts">
/** Step one of Analyse's picker: Migration or Spread, the view the species picked next opens in. */
import { useStore } from '@nanostores/vue';
import { $analyseView, type AnalyseView } from '~/stores/analyse';

const VIEW_CHOICES: readonly { view: AnalyseView; label: string; detail: string }[] = [
  { view: 'migration', label: 'Migration', detail: 'Month by month, through a year' },
  { view: 'spread', label: 'Spread', detail: 'Year by year, where it was recorded' },
];

const view = useStore($analyseView);
</script>

<template>
  <div class="grid grid-cols-2 gap-2">
    <button
      v-for="choice in VIEW_CHOICES"
      :key="choice.view"
      type="button"
      class="choice"
      :aria-pressed="view === choice.view"
      @click="$analyseView.set(choice.view)"
    >
      <span class="flex items-baseline justify-between gap-2 text-sm text-text">
        {{ choice.label }}
        <span v-if="view === choice.view" class="selected-label text-[0.6875rem]">Selected</span>
      </span>
      <span class="text-xs text-subtle">{{ choice.detail }}</span>
    </button>
  </div>
</template>

<style scoped>
.choice {
  display: flex;
  flex-direction: column;
  gap: 0.125rem;
  min-height: 2.75rem;
  padding: 0.5rem 0.75rem;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  text-align: left;
  transition: background var(--dur-fast) var(--ease);
}
.choice:hover {
  background: var(--surface-2);
}
.choice[aria-pressed='true'] {
  border-color: var(--accent);
  background: var(--accent-soft);
}
/* Accent text on the accent tint falls short of 4.5:1 on paper (4.3:1); a touch of the text colour lifts it to 5.3:1. */
.selected-label {
  color: color-mix(in srgb, var(--accent) 85%, var(--text));
}
</style>
