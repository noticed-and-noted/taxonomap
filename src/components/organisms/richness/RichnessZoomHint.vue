<script setup lang="ts">
/** Says to zoom in while the hexagon width picked is too small to draw, so the map shows wider ones. Otherwise nothing. */
import { useStore } from '@nanostores/vue';
import { computed } from 'vue';
import { HEX_WIDTH_KM, pickedLevel } from '~/lib/richness/view';
import { $richnessMap, $richnessSize } from '~/stores/richness';

const map = useStore($richnessMap);
const size = useStore($richnessSize);

/** The width picked, in km, while the map can't draw it. */
const waitingWidth = computed(() => {
  const picked = pickedLevel(size.value);
  return picked && picked > map.value.level ? HEX_WIDTH_KM[picked] : undefined;
});
</script>

<template>
  <p v-if="waitingWidth" class="text-xs text-muted">Zoom in for {{ waitingWidth }} km hexagons</p>
</template>
