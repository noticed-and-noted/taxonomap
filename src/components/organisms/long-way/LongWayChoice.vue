<script setup lang="ts">
/** One thing to do next, as a full-width button: a photo if it has one, a name, a line under it and its odds and risk. */
defineProps<{
  label: string;
  note: string;
  odds?: string | undefined;
  gain?: string | undefined;
  risk?: string | undefined;
  isRisky?: boolean;
}>();
</script>

<template>
  <button
    type="button"
    class="flex w-full items-center gap-3 rounded-lg border border-border bg-surface-2 p-2.5 text-left hover:border-border-strong hover:bg-surface-3"
  >
    <slot />
    <span class="min-w-0 flex-1">
      <span class="block font-medium">{{ label }}</span>
      <span class="block text-sm text-muted">{{ note }}</span>
    </span>
    <span v-if="odds || gain" class="shrink-0 text-right text-sm tabular-nums">
      <span v-if="gain" class="block font-medium">{{ gain }}</span>
      <span v-if="odds" class="block text-muted">{{ odds }}</span>
      <span v-if="risk" class="block text-xs" :class="isRisky ? 'text-danger' : 'text-muted'">{{ risk }}</span>
    </span>
  </button>
</template>
