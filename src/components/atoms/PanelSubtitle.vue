<script setup lang="ts">
/**
 * Small details after a panel's title, set off by a hairline: the first part in muted text, the rest fainter
 * ("32.60° N, 36.22° E", "380 km²").
 */
defineProps<{ parts: readonly string[] }>();
</script>

<template>
  <span class="flex min-w-0 items-center gap-2.5 self-center font-sans text-xs tabular-nums">
    <span class="h-4 w-px shrink-0 bg-border-strong" aria-hidden="true" />
    <span
      v-for="(part, index) in parts"
      :key="part"
      class="truncate"
      :class="index === 0 ? 'text-muted' : 'text-subtle'"
      >{{ part }}</span
    >
  </span>
</template>
