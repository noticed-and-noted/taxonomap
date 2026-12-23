<script setup lang="ts">
/** Says to zoom in while the hexagon size picked is too small to draw, so the map shows larger ones. Otherwise nothing. */
import { useStore } from '@nanostores/vue';
import { computed } from 'vue';
import { pickedLevel, SIZE_NAMES } from '~/lib/richness/view';
import { $richnessMap, $richnessSize } from '~/stores/richness';

const map = useStore($richnessMap);
const size = useStore($richnessSize);

/** The size picked, while the map can't draw it. */
const waitingSize = computed(() => {
  const picked = pickedLevel(size.value);
  return picked && picked > map.value.level ? SIZE_NAMES[size.value].spokenLabel.toLowerCase() : undefined;
});
</script>

<template>
  <p v-if="waitingSize" class="text-xs text-muted">Zoom in for {{ waitingSize }} hexagons</p>
</template>
