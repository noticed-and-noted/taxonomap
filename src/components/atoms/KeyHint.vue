<script setup lang="ts">
/** A keyboard key or shortcut shown beside the control it triggers, such as ↵ or ⌘K. */
defineProps<{ keys: string }>();
</script>

<template>
  <kbd
    class="inline-grid h-5 min-w-5 place-items-center rounded border border-border-strong bg-surface px-1 font-sans text-[0.6875rem] leading-none text-muted"
    >{{ keys }}</kbd
  >
</template>
