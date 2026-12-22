<script setup lang="ts">
/**
 * A window's foot: a 37 px `--surface-2` band ruled off above. Status at the left (the default slot: a live count,
 * a hint, a saved state), key hints at the right (`hints`, most used last). Touch screens hide the hints and keep
 * the status; a foot with only hints hides altogether there.
 */
</script>

<template>
  <div class="panel-foot" :class="{ 'hints-only': !$slots.default }">
    <span v-if="$slots.default" class="status"><slot /></span>
    <span v-if="$slots.hints" class="hints"><slot name="hints" /></span>
  </div>
</template>

<style scoped>
.panel-foot {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  gap: 0.875rem;
  min-height: 2.3125rem;
  padding: 0.375rem 1rem;
  border-top: 1px solid var(--border);
  background: var(--surface-2);
  color: var(--text-subtle);
  font-size: 0.75rem;
  white-space: nowrap;
}

.status {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
}

.hints {
  display: flex;
  align-items: center;
  gap: 0.875rem;
  margin-left: auto;
}

/* Key hints come in pairs of a keycap and its word. */
.hints :deep(.hint) {
  display: flex;
  align-items: center;
  gap: 0.375rem;
}

@media (pointer: coarse) {
  .hints,
  .panel-foot.hints-only {
    display: none;
  }
}
</style>
