<script setup lang="ts">
/** Map setting: how see-through the hexagons are, so the basemap shows through them more or less. */
import { useStore } from '@nanostores/vue';
import SliderRow from '~/components/molecules/SliderRow.vue';
import { $hexOpacity, MAX_HEX_OPACITY, MIN_HEX_OPACITY, setHexOpacity } from '~/stores/hex-opacity';

const OPACITY_STEP = 0.02;

const opacity = useStore($hexOpacity);
</script>

<template>
  <SliderRow
    label="Hexagon opacity"
    hint="See more of the map under the records"
    :min="MIN_HEX_OPACITY"
    :max="MAX_HEX_OPACITY"
    :step="OPACITY_STEP"
    :model-value="opacity"
    @update:model-value="setHexOpacity"
  />
</template>
