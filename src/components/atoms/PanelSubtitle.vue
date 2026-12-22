<script lang="ts">
/** One small detail after a panel's title: plain text, or a scientific name. */
export type SubtitlePart = string | { label: string; isScientific: boolean };
</script>

<script setup lang="ts">
/**
 * Small details after a panel's title, set off by a hairline, or under it with no hairline when stacked, the parts
 * then split by dots: the first part in muted text, the rest fainter ("32.60° N, 36.22° E", "380 km²").
 */
import { computed } from 'vue';

const props = defineProps<{ parts: readonly SubtitlePart[]; isStacked?: boolean }>();

const details = computed(() =>
  props.parts.map((part) => (typeof part === 'string' ? { label: part, isScientific: false } : part)),
);
</script>

<template>
  <span
    class="flex max-w-full min-w-0 items-center font-sans text-xs tabular-nums"
    :class="isStacked ? 'gap-1.5 self-start' : 'gap-2.5 self-center'"
  >
    <span v-if="!isStacked" class="h-4 w-px shrink-0 bg-border-strong" aria-hidden="true" />
    <template v-for="(detail, index) in details" :key="detail.label">
      <span v-if="isStacked && index > 0" class="shrink-0 text-subtle" aria-hidden="true">·</span>
      <span
        class="truncate"
        :class="[index === 0 ? 'text-muted' : 'text-subtle', { 'sci-name': detail.isScientific }]"
        >{{ detail.label }}</span
      >
    </template>
  </span>
</template>
