<script setup lang="ts">
/** A small square in the map's colour for a step on the recording scale. Name the step beside it. */
import type { RecordingStep } from '~/lib/richness/steps';
import { stepColour } from './stepColour';

defineProps<{ step: RecordingStep }>();
</script>

<template>
  <span
    class="block size-2.5 shrink-0 rounded-sm shadow-[0_0_0_1px_var(--border)]"
    :style="{ background: stepColour(step) }"
    aria-hidden="true"
  ></span>
</template>
