<script setup lang="ts">
/** One hexagon's step on the recording scale, as four segments filled up to it in the map's colour. Name the step beside it. */
import type { RecordingStep } from '~/lib/richness/steps';
import { stepColour } from './stepColour';

defineProps<{ step: RecordingStep }>();

const SEGMENTS = 4;
</script>

<template>
  <span class="flex shrink-0 gap-0.5" aria-hidden="true">
    <span
      v-for="segment in SEGMENTS"
      :key="segment"
      class="h-2.5 flex-1 rounded-[1px] shadow-[0_0_0_1px_var(--border)]"
      :style="{ background: segment <= step ? stepColour(step) : 'var(--surface-3)' }"
    ></span>
  </span>
</template>
