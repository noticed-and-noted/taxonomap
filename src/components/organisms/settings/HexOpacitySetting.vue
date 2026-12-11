<script setup lang="ts">
/** Map setting: how see-through the hexagons are, so the basemap shows through them more or less. */
import { useStore } from '@nanostores/vue';
import { computed, useId } from 'vue';
import { $hexOpacity, MAX_HEX_OPACITY, MIN_HEX_OPACITY, setHexOpacity } from '~/stores/hex-opacity';

const OPACITY_STEP = 0.02;

const opacity = useStore($hexOpacity);
const percent = computed(() => `${Math.round(opacity.value * 100)}%`);
// Unique per instance: the rail flyout and the phone sheet can both render one.
const inputId = `hex-opacity-${useId()}`;
</script>

<template>
  <div>
    <div class="flex items-baseline justify-between gap-2">
      <label :for="inputId" class="filter-label">Hexagon opacity</label>
      <span class="text-xs text-muted tabular-nums" aria-hidden="true">{{ percent }}</span>
    </div>
    <input
      :id="inputId"
      type="range"
      class="opacity-slider"
      :min="MIN_HEX_OPACITY"
      :max="MAX_HEX_OPACITY"
      :step="OPACITY_STEP"
      :value="opacity"
      :aria-valuetext="percent"
      :aria-describedby="`${inputId}-hint`"
      @input="setHexOpacity(Number(($event.target as HTMLInputElement).value))"
    />
    <p :id="`${inputId}-hint`" class="filter-hint">Lower it to see more of the map under the records.</p>
  </div>
</template>

<style scoped>
.opacity-slider {
  display: block;
  width: 100%;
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
