<script setup lang="ts">
/** How well recorded the selection is for the group on the map: its hexagons by step, or one hexagon's own rating. */
import { computed } from 'vue';
import DotTag from '~/components/atoms/DotTag.vue';
import SkeletonBlock from '~/components/atoms/SkeletonBlock.vue';
import StepBar from '~/components/atoms/StepBar.vue';
import StepPips from '~/components/atoms/StepPips.vue';
import StepSquare from '~/components/atoms/StepSquare.vue';
import { countSteps } from '~/lib/gis/coverage';
import type { Coverage, RatedGroup } from '~/lib/gis/loadCoverage';
import { full } from '~/lib/format';
import { RECORDING_LABELS, SHORT_RECORDING_LABELS } from '~/lib/stats/wording';

const props = defineProps<{
  /** Undefined while they load. */
  coverage: Coverage | undefined;
  group: RatedGroup | undefined;
  title: string;
  /** The area is smaller than the one hexagon rated. */
  isAround: boolean;
}>();

const counts = computed(() =>
  props.coverage && props.group ? countSteps(props.coverage.hexes, props.group.ratings) : null,
);
const onlyStep = computed(() =>
  props.coverage?.hexes.length === 1 && props.group ? props.group.ratings(props.coverage.hexes[0]!).step : null,
);
const summary = computed(() =>
  (counts.value ?? []).map(({ step, count }) => `${SHORT_RECORDING_LABELS[step]} ${full(count)}`).join(', '),
);
</script>

<template>
  <section class="border-b border-border px-4 pt-3.5 pb-4">
    <h3 class="flex items-center justify-between gap-2.5 font-sans text-sm font-medium">
      {{ title }}: how well recorded
      <DotTag>Experimental</DotTag>
    </h3>
    <SkeletonBlock v-if="!counts" class="mt-2.5" height="2.5rem" label="Loading how well recorded" />
    <template v-else-if="onlyStep !== null">
      <p class="mt-2.5 flex items-center justify-between gap-3">
        <span class="font-serif text-xl leading-6.5">{{ RECORDING_LABELS[onlyStep] }}</span>
        <StepPips class="w-30" :step="onlyStep" />
      </p>
      <p v-if="isAround" class="mt-2.5 text-xs leading-relaxed text-subtle">
        This area is smaller than one hexagon, so this is the rating of the hexagon around it.
      </p>
    </template>
    <template v-else>
      <StepBar class="mt-2.5" :counts="counts" :label="summary" />
      <ul class="mt-2.5 flex flex-wrap gap-x-3.5 gap-y-1 text-xs text-muted">
        <li v-for="{ step, count } in counts" :key="step" class="flex items-center gap-1.5">
          <StepSquare :step="step" />{{ SHORT_RECORDING_LABELS[step] }}
          <span class="text-text tabular-nums">{{ full(count) }}</span>
        </li>
      </ul>
      <slot />
    </template>
  </section>
</template>
