<script setup lang="ts">
/** A mode or page in the header search: its icon, its name and, from 640 px, a few words on what it shows. */
import PathIcon from '~/components/atoms/PathIcon.vue';
import type { OmniboxOption } from './omniboxOptions';

defineProps<{ option: Extract<OmniboxOption, { kind: 'destination' }> }>();
</script>

<template>
  <PathIcon
    :path="option.destination.icon"
    class="size-4 shrink-0"
    :class="option.isCurrent ? 'current' : 'text-subtle'"
  />
  <span class="min-w-0 flex-1 truncate" :class="option.isCurrent ? 'current' : 'text-text'"
    >{{ option.destination.label }}<span v-if="option.isCurrent" class="sr-only"> (you’re here)</span></span
  >
  <span class="truncate text-xs text-muted max-sm:hidden">{{ option.destination.description }}</span>
</template>

<style scoped>
/* On the accent tint, plain accent falls short of AA on paper. */
.current {
  color: color-mix(in srgb, var(--accent) 85%, var(--text));
}
</style>
