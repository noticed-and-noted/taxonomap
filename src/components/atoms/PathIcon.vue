<script setup lang="ts">
/** A house stroke icon drawn from an option's own path, where UiIcon's names don't cover it. Size it with a class. */
defineProps<{ path: string }>();
</script>

<template>
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true">
    <path :d="path" stroke-linecap="round" stroke-linejoin="round" />
  </svg>
</template>
