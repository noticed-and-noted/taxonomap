<script setup lang="ts">
/** A small bordered button for one of several lists or scopes, outlined in the accent while it is the one showing. */
defineProps<{ isOn: boolean }>();
</script>

<template>
  <button type="button" class="filter-chip" :aria-pressed="isOn"><slot /></button>
</template>

<style scoped>
.filter-chip {
  min-height: 2rem;
  padding: 0 0.5rem;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  color: var(--text-muted);
  font-size: 0.75rem;
  white-space: nowrap;
}
.filter-chip:hover:not(:disabled) {
  border-color: var(--border-strong);
  color: var(--text);
}
.filter-chip[aria-pressed='true'] {
  border-color: var(--accent);
  background: var(--accent-soft);
  color: var(--text);
}
.filter-chip:disabled {
  opacity: 0.45;
}
@media (max-width: 767px), (pointer: coarse) {
  .filter-chip {
    min-height: 2.75rem;
  }
}
</style>
