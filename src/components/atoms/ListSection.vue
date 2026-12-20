<script setup lang="ts">
/**
 * A section head in a window's list: its name in 12 px `--text-muted` medium, and at the right a count or note
 * (the `detail` prop or slot) in `--text-subtle`. `headingTag` makes it a heading for screen readers, or a `span`
 * inside a fieldset's legend.
 */
defineProps<{
  title: string;
  detail?: string | number | undefined;
  headingTag?: 'h3' | 'h4' | 'p' | 'span';
}>();
</script>

<template>
  <component :is="headingTag ?? 'p'" class="list-section">
    <span class="name">{{ title }}</span>
    <span v-if="detail != null || $slots.detail" class="detail"
      ><slot name="detail">{{ detail }}</slot></span
    >
  </component>
</template>

<style scoped>
.list-section {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 0.75rem;
  margin: 0;
  padding: 0.75rem 0.5rem 0.375rem;
  color: var(--text-subtle);
  /* As a heading it would take the serif heading face. */
  font-family: var(--font-sans);
  font-size: 0.75rem;
  font-weight: 400;
}

.name {
  color: var(--text-muted);
  font-weight: 500;
}

.detail {
  font-variant-numeric: tabular-nums;
  text-align: right;
}
</style>
