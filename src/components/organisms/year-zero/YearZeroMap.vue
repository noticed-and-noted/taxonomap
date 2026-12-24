<script setup lang="ts">
/**
 * Year Zero's map: a flat one of its own, framed on the round's place, with the hexagons recorded by the year showing.
 * It draws them as Analyse's Spread does (new ones light, earlier ones dark), over the same basemap.
 */
import 'maplibre-gl/dist/maplibre-gl.css';
import mapWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import type { GeoJSONSource, LngLatBoundsLike, Map as MlMap, StyleSpecification } from 'maplibre-gl';
import { onBeforeUnmount, onMounted, ref, watch } from 'vue';
import WebglNotice from '~/components/organisms/map/WebglNotice.vue';
import { tameAttribution } from '~/lib/map/attribution';
import { readMapColors } from '~/lib/map/mapColors';
import { drawSpreadCells } from '~/lib/map/spreadSource';
import { buildStyle, EMPTY, showOverlay, SPREAD_LAYER, spreadFillColor } from '~/lib/map/style';
import { currentTheme } from '~/lib/theme';
import { cellsUpTo, type SpreadCell } from '~/lib/year-zero/cells';
import type { SpreadPuzzle } from '~/lib/year-zero/puzzles';

const props = defineProps<{
  box: SpreadPuzzle['box'];
  cells: readonly SpreadCell[];
  year: number;
  label: string;
}>();
/** The map can show cells: until then there is nothing to watch. */
const isReady = defineModel<boolean>('isReady', { required: true });

const SPREAD_SOURCE = 'spread';
const FRAME_PADDING_PX = 12;

const container = ref<HTMLElement>();
const isUnsupported = ref(false);
let map: MlMap | undefined;
let isUnmounted = false;
const cleanups: (() => void)[] = [];

const bounds = (): LngLatBoundsLike => [...props.box] as [number, number, number, number];

/** The basemap in the page's theme, flat, with nothing drawn yet. */
async function flatStyle(): Promise<StyleSpecification> {
  const noData = { hexes: null, selected: EMPTY, near: EMPTY };
  const style = await buildStyle('plain', currentTheme(), readMapColors(), noData);
  return { ...style, projection: { type: 'mercator' } };
}

/** Draws the cells recorded by the year showing. */
function draw() {
  const source = map?.getSource<GeoJSONSource>(SPREAD_SOURCE);
  if (!map || !source) return;
  const shown = cellsUpTo(props.cells, props.year);
  drawSpreadCells(source, shown);
  showOverlay(map, SPREAD_SOURCE, shown.features.length > 0);
}

/** Colours the cells for the theme and draws them, once a style is in. */
function onStyle() {
  map!.setPaintProperty(SPREAD_LAYER, 'fill-color', spreadFillColor(currentTheme()));
  draw();
  isReady.value = true;
}

/** Follows a change of theme. */
async function restyle() {
  const style = await flatStyle();
  if (!isUnmounted) map?.setStyle(style, { diff: false });
}

/** Makes the map in its box. */
async function startMap(element: HTMLElement) {
  const [maplibre, style] = await Promise.all([import('maplibre-gl'), flatStyle()]);
  if (isUnmounted) return;
  maplibre.setWorkerUrl(mapWorkerUrl);
  map = new maplibre.Map({
    container: element,
    style,
    bounds: bounds(),
    fitBoundsOptions: { padding: FRAME_PADDING_PX },
    attributionControl: { compact: true },
    // The page scrolls past the map, so it takes two fingers, or Ctrl and the wheel, to move it.
    cooperativeGestures: true,
    dragRotate: false,
    maxPitch: 0,
    renderWorldCopies: false,
  });
  map.touchZoomRotate.disableRotation();
  map.getCanvas().setAttribute('aria-label', props.label);
  map.on('style.load', onStyle);
  cleanups.push(tameAttribution(map, element, true));
}

onMounted(() => {
  if (!document.createElement('canvas').getContext('webgl2')) {
    isUnsupported.value = true;
    return;
  }
  document.addEventListener('themechange', restyle);
  cleanups.push(() => document.removeEventListener('themechange', restyle));
  void startMap(container.value!);
});

watch([() => props.cells, () => props.year], draw);
watch(
  () => props.box,
  () => {
    map?.fitBounds(bounds(), { padding: FRAME_PADDING_PX, duration: 0 });
    map?.getCanvas().setAttribute('aria-label', props.label);
  },
);

onBeforeUnmount(() => {
  isUnmounted = true;
  cleanups.forEach((cleanup) => cleanup());
  map?.remove();
});
</script>

<template>
  <div class="relative size-full">
    <WebglNotice v-if="isUnsupported" />
    <div v-else ref="container" class="size-full" />
  </div>
</template>

<style scoped>
/* MapLibre's credits, in the theme's colours; its button is a black drawing, so forest turns it light. */
.relative :deep(.maplibregl-ctrl-attrib) {
  border-radius: var(--radius);
  background: var(--surface);
  color: var(--text);
}

.relative :deep(.maplibregl-ctrl-attrib a) {
  color: inherit;
}

.relative :deep(.maplibregl-ctrl-attrib-button) {
  background-color: transparent;
}

:global([data-theme='dark'] .year-zero .maplibregl-ctrl-attrib-button) {
  filter: invert(1);
}

.relative :deep(:is(.maplibregl-ctrl-attrib-button, canvas):focus-visible) {
  outline: 2px solid var(--focus);
  outline-offset: -2px;
  box-shadow: none;
}
</style>
