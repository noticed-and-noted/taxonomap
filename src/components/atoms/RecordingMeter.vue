<script setup lang="ts">
/** How well recorded a place is, as four segments filled up to its step. Name the step beside it, as this is hidden from screen readers. */
import type { RecordingStep } from '~/lib/richness/recording';

defineProps<{
  /** 0 fills none: too few records to tell. */
  step: RecordingStep;
  /** The headline's: taller, across the full width. */
  isLarge?: boolean;
}>();

const SEGMENTS = 4;
</script>

<template>
  <span class="grid grid-cols-4" :class="isLarge ? 'h-3.5 gap-[3px]' : 'h-2 w-14 gap-0.5'" aria-hidden="true">
    <span
      v-for="segment in SEGMENTS"
      :key="segment"
      class="border first:rounded-l-sm last:rounded-r-sm"
      :class="segment <= step ? 'border-(--ramp-4) bg-(--ramp-4)' : 'border-border-strong bg-surface-2'"
    ></span>
  </span>
</template>
