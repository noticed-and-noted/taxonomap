<script setup lang="ts">
/** Map setting: how see-through the hexagons are, so the basemap shows through them more or less. */
import { useStore } from '@nanostores/vue';
import { computed, useId } from 'vue';
import FieldRow from '~/components/atoms/FieldRow.vue';
import { $hexOpacity, MAX_HEX_OPACITY, MIN_HEX_OPACITY, setHexOpacity } from '~/stores/hex-opacity';

const OPACITY_STEP = 0.02;

const opacity = useStore($hexOpacity);
const percent = computed(() => `${Math.round(opacity.value * 100)}%`);
// Unique per instance: the rail flyout and the phone sheet can both render one.
const inputId = `hex-opacity-${useId()}`;
</script>

<template>
  <FieldRow label="Hexagon opacity" hint="See more of the map under the records" :label-for="inputId">
    <input
      :id="inputId"
      type="range"
      class="opacity-slider"
      :min="MIN_HEX_OPACITY"
      :max="MAX_HEX_OPACITY"
      :step="OPACITY_STEP"
      :value="opacity"
      :aria-valuetext="percent"
      @input="setHexOpacity(Number(($event.target as HTMLInputElement).value))"
    />
    <span class="w-9 text-right text-xs text-muted tabular-nums" aria-hidden="true">{{ percent }}</span>
  </FieldRow>
</template>

<style scoped>
.opacity-slider {
  width: 7rem;
  min-height: 2.75rem;
  accent-color: var(--accent);
  cursor: pointer;
}

@media (min-width: 640px) {
  .opacity-slider {
    min-height: 1.5rem;
  }
}
</style>
