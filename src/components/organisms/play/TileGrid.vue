<script setup lang="ts">
/** The tiles still to sort, four to a row: each a toggle that takes the selected tint when picked. */
import { GROUP_SIZE } from '~/lib/play/four-of-a-kind';

const props = defineProps<{ labels: readonly string[]; picked: readonly string[] }>();
const emit = defineEmits<{ toggle: [label: string] }>();

const isPicked = (label: string) => props.picked.includes(label);

/** With four picked, the others do nothing until one is put back. */
const isIdle = (label: string) => props.picked.length === GROUP_SIZE && !isPicked(label);

/** Letters in the longest word, which sets the size that fits a tile. */
const longestWord = (label: string) => Math.max(...label.split(/[\s-]/).map((word) => word.length));
</script>

<template>
  <div class="tile-grid" role="group" aria-label="Species to sort">
    <button
      v-for="label in labels"
      :key="label"
      type="button"
      class="tile"
      :aria-pressed="isPicked(label)"
      :aria-disabled="isIdle(label) || undefined"
      @click="emit('toggle', label)"
    >
      <span class="tile-label" :style="{ '--letters': longestWord(label) }">{{ label }}</span>
    </button>
  </div>
</template>

<style scoped>
.tile-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 0.375rem;
}

.tile {
  container-type: inline-size;
  display: grid;
  place-items: center;
  height: 3.75rem;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  background: var(--surface-2);
  color: var(--text);
  text-align: center;
  user-select: none;
  touch-action: manipulation;
  transition:
    background-color var(--dur-fast) var(--ease),
    border-color var(--dur-fast) var(--ease);
}

/* A letter is about 0.62em wide, so a long word shrinks to stay on one line. */
.tile-label {
  max-width: 100%;
  padding-inline: 0.125rem;
  font-size: min(0.875rem, calc((100cqw - 0.375rem) / (var(--letters) * 0.62)));
  font-weight: 500;
  line-height: 1.2;
}

/* Phones: low enough that the whole board fits the half-height sheet. */
@media (max-width: 767.98px) {
  .tile {
    height: 3.25rem;
  }
}

@media (hover: hover) {
  .tile:not([aria-disabled='true']):hover {
    border-color: var(--border-strong);
    background: var(--surface-3);
  }
}

.tile[aria-pressed='true'] {
  border-color: var(--accent);
  background: var(--accent-soft);
}

.tile[aria-disabled='true'] {
  color: var(--text-muted);
  cursor: default;
}
</style>
