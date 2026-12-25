<script setup lang="ts">
/** A hexagon few have looked at: where it is and how well recorded. Hovering outlines it on the map; a click picks it. */
import { useStore } from '@nanostores/vue';
import { computed } from 'vue';
import StepSquare from '~/components/atoms/StepSquare.vue';
import type { Gap } from '~/lib/gis/coverage';
import { placeName } from '~/lib/gis/naming';
import { centreOf } from '~/lib/richness/hexGrid';
import { SHORT_RECORDING_LABELS } from '~/lib/stats/wording';
import { pickHex } from '~/stores/drawn';
import { $hoveredHex, $towns } from '~/stores/gis';

const props = defineProps<{
  gap: Gap;
  /** Its number on the map. */
  number?: number;
}>();

const towns = useStore($towns);
const place = computed(() => placeName(centreOf(props.gap.hex), towns.value));
</script>

<template>
  <button
    type="button"
    class="gis-row"
    @click="pickHex(gap.hex, false)"
    @pointerenter="$hoveredHex.set(gap.hex)"
    @pointerleave="$hoveredHex.set(null)"
  >
    <span
      v-if="number"
      class="grid size-5 place-items-center rounded-full border border-border-strong text-[0.6875rem] tabular-nums"
      >{{ number }}</span
    >
    <span class="min-w-0 flex-1 truncate">{{ place }}</span>
    <span class="flex items-center gap-1.5 text-xs text-muted">
      <StepSquare :step="gap.step" />{{ SHORT_RECORDING_LABELS[gap.step] }}
    </span>
  </button>
</template>
