<script setup lang="ts">
/**
 * A small 20 px tag on `--surface-3`: a rank (Species, Family), a status (Migrates, Introduced) or a source.
 * `dot` puts a coloured dot before the words, so the colour is never the only cue.
 */
defineProps<{ dot?: string | undefined }>();
</script>

<template>
  <span class="dot-tag">
    <span v-if="dot" class="dot" :style="{ background: dot }" aria-hidden="true"></span>
    <slot />
  </span>
</template>

<style scoped>
.dot-tag {
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  gap: 0.3125rem;
  height: 1.25rem;
  padding: 0 0.4375rem;
  border-radius: var(--radius-sm);
  background: var(--surface-3);
  color: var(--text-muted);
  font-size: 0.6875rem;
  white-space: nowrap;
}

.dot {
  width: 0.375rem;
  height: 0.375rem;
  border-radius: 50%;
}
</style>
