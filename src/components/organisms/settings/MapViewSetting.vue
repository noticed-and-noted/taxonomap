<script setup lang="ts">
/** Map settings: fill the screen, where the browser can, and hide everything over the map. */
import { useStore } from '@nanostores/vue';
import ToggleSwitch from '~/components/atoms/ToggleSwitch.vue';
import { $isFullscreen, $isMapOnly, canGoFullscreen, toggleFullscreen } from '~/stores/map-view-mode';

const isFullscreen = useStore($isFullscreen);
const isMapOnly = useStore($isMapOnly);
</script>

<template>
  <div class="px-2">
    <ToggleSwitch
      v-if="canGoFullscreen()"
      label="Full screen"
      detail="Or press F on the map"
      :model-value="isFullscreen"
      @update:model-value="toggleFullscreen"
    />
    <ToggleSwitch
      label="Hide controls"
      detail="Only the map and its credits. Or press H on the map"
      :model-value="isMapOnly"
      @update:model-value="(isOn) => $isMapOnly.set(isOn)"
    />
  </div>
</template>
