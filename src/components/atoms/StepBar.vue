<script setup lang="ts">
/**
 * How well recorded many hexagons are, as one bar parted by step, best first, in the map's colours. The figures it
 * stands for belong beside it or in its label.
 */
import type { StepCount } from '~/lib/gis/coverage';
import { SHORT_RECORDING_LABELS } from '~/lib/stats/wording';
import { stepColour } from './stepColour';

defineProps<{ counts: readonly StepCount[]; label: string }>();
</script>

<template>
  <span
    class="flex h-3 gap-px overflow-hidden rounded-sm shadow-[0_0_0_1px_var(--border)]"
    role="img"
    :aria-label="label"
  >
    <span
      v-for="{ step, count, share } in counts.filter((entry) => entry.count)"
      :key="step"
      class="block h-full"
      :title="`${SHORT_RECORDING_LABELS[step]}: ${count}`"
      :style="{ flex: `${share} 0 0`, background: stepColour(step) }"
    ></span>
  </span>
</template>
