<script setup lang="ts">
/**
 * A record count's change since the step before, inline as a stock ticker shows it: a small chip with a solid
 * triangle and the number, then the step it's measured against ("vs Apr"). While it loads the chip keeps its place and
 * shimmers, so nothing moves when the number arrives. The words ("Down 234 records since Dec") are read out and shown
 * on hover. Direction is carried by the triangle, never by colour.
 */
import { computed } from 'vue';
import SkeletonBlock from '~/components/atoms/SkeletonBlock.vue';
import { changeLabel } from '~/lib/analyse/cellChange';
import { compact } from '~/lib/format';

const { delta, since } = defineProps<{
  /** Null while the change loads. */
  delta: number | null;
  /** The step before, as a label. */
  since: string;
}>();

const label = computed(() => (delta === null ? `Loading the change since ${since}` : changeLabel(delta, since)));
</script>

<template>
  <span
    class="inline-flex items-center gap-1.5 leading-none whitespace-nowrap"
    :title="delta === null ? undefined : label"
  >
    <span
      class="inline-flex h-[1.5em] min-w-[3em] items-center justify-center gap-1 rounded-sm bg-surface-2 px-1.5 text-text tabular-nums"
    >
      <SkeletonBlock v-if="delta === null" width="1.75em" height="0.5em" rounded="sm" :label="label" />
      <template v-else>
        <!-- A solid triangle reads as a ticker at this size, where the stroke arrows thin out. -->
        <svg
          v-if="delta !== 0"
          viewBox="0 0 10 10"
          class="size-[0.55em] shrink-0 fill-current text-muted"
          :class="{ 'rotate-180': delta < 0 }"
          aria-hidden="true"
        >
          <path d="M5 1.5 9.5 8.5h-9z" />
        </svg>
        <span class="sr-only">{{ label }}</span>
        <span aria-hidden="true">{{ compact(Math.abs(delta)) }}</span>
      </template>
    </span>
    <span class="text-subtle" aria-hidden="true">vs {{ since }}</span>
  </span>
</template>
