<script setup lang="ts">
/** The map's scale, and where its middle is, or the hexagon under the pointer. */
import { useStore } from '@nanostores/vue';
import { computed } from 'vue';
import { coordinates, distance } from '~/lib/format';
import { placeName } from '~/lib/gis/naming';
import { scaleBar } from '~/lib/gis/scale';
import { centreOf } from '~/lib/richness/hexGrid';
import { $gisCentre, $hoveredHex, $towns } from '~/stores/gis';

const METRES_PER_KM = 1000;

const centre = useStore($gisCentre);
const hovered = useStore($hoveredHex);
const towns = useStore($towns);

const bar = computed(() => centre.value && scaleBar(centre.value.kmPerPixel));
const place = computed(() => (hovered.value ? centreOf(hovered.value) : centre.value?.place));
const name = computed(() => (hovered.value ? placeName(centreOf(hovered.value), towns.value) : 'Centre of the map'));
const position = computed(() => place.value && coordinates(place.value[0], place.value[1]));
</script>

<template>
  <div
    v-if="bar"
    class="gis-scale absolute bottom-3 flex h-8 max-w-100 items-center gap-3.5 overflow-hidden rounded-md border border-border bg-surface px-3 text-xs whitespace-nowrap text-muted tabular-nums shadow-panel"
  >
    <span class="flex flex-col items-center text-[0.6875rem] leading-[0.8125rem] text-text">
      {{ distance(bar.km * METRES_PER_KM) }}
      <span class="block h-1 border border-t-0 border-text" :style="{ width: `${bar.pixels}px` }"></span>
    </span>
    <span v-if="name !== position" class="truncate">{{ name }}</span>
    <span>{{ position }}</span>
  </div>
</template>

<style scoped>
.gis-scale {
  left: calc(var(--gis-left) + 0.75rem);
}
</style>
