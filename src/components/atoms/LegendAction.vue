<script setup lang="ts">
/** The full-width button under a map legend's notice, such as "Fly to nearest". */
</script>

<template>
  <button type="button" class="legend-action"><slot /></button>
</template>

<style scoped>
.legend-action {
  margin-top: 0.625rem;
  width: 100%;
  padding: 0.375rem 0.625rem;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  background: var(--surface-2);
  font-size: 0.75rem;
  color: var(--text);
}
.legend-action:hover {
  border-color: var(--border-strong);
}
@media (max-width: 639px) {
  .legend-action {
    min-height: 2.75rem;
  }
}
</style>
