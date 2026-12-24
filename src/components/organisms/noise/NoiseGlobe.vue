<script setup lang="ts">
/**
 * The globe a pin is dropped on, by a click, or with the keyboard: arrows turn it and Enter pins its middle.
 * Once there is a range to show, it draws it and turns to the part nearest the pin.
 */
import 'maplibre-gl/dist/maplibre-gl.css';
import type { Map as MlMap } from 'maplibre-gl';
import { onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { tameAttribution } from '~/lib/map/attribution';
import { keepGlobeTilesOnWrapJumps } from '~/lib/map/globeWrap';
import { HEX_MAP_OPTIONS } from '~/lib/map/hexSource';
import { loadMapLibre } from '~/lib/map/load';
import type { Hex, LngLat } from '~/lib/map/occGrid';
import { PIN_CURSOR } from '~/lib/map/pinCursors';
import { placeAt } from '~/lib/map/screen';
import { drawAnswer, globeStyle } from '~/lib/noise/globe';
import { mapPixelRatio, prefersReducedMotion } from '~/stores/reading';

const props = defineProps<{
  pin: LngLat | null;
  /** Where the animal lives; empty until it is given away. */
  range: readonly Hex[];
  /** Where to turn once the range shows. */
  nearest: LngLat | null;
  /** Whether a click still moves the pin. */
  isPinning: boolean;
}>();
const emit = defineEmits<{ pin: [place: LngLat]; unsupported: [] }>();

const START_CENTRE: LngLat = [10, 15];
const START_ZOOM = 1.2;
const MIN_ZOOM = 0.6;
const MAX_ZOOM = 7;
const ANSWER_ZOOM = 2;

const container = ref<HTMLDivElement>();
const cleanups: (() => void)[] = [];
let map: MlMap | undefined;
let isUnmounted = false;

const hasWebgl2 = () => Boolean(document.createElement('canvas').getContext('webgl2'));

function pinAt(pixelX: number, pixelY: number) {
  const place = map && props.isPinning ? placeAt(map, pixelX, pixelY) : null;
  if (place) emit('pin', place);
}

function pinMiddle() {
  if (map) pinAt(map.getCanvas().clientWidth / 2, map.getCanvas().clientHeight / 2);
}

function draw() {
  if (!map) return;
  drawAnswer(map, props.pin, props.range);
  map.getCanvas().style.cursor = props.isPinning ? PIN_CURSOR : '';
}

/** Turns to where the animal lives, or jumps there for viewers who asked for less motion. */
function turnToRange() {
  if (!map || !props.nearest) return;
  const view = { center: props.nearest, zoom: ANSWER_ZOOM };
  if (prefersReducedMotion()) map.jumpTo(view);
  else map.flyTo(view);
}

/** Follows the page: the theme's colours, and the globe's own box. */
function followPage(element: HTMLElement) {
  const themeObserver = new MutationObserver(() => void globeStyle().then((style) => map?.setStyle(style)));
  themeObserver.observe(document.documentElement, { attributeFilter: ['data-theme'] });
  const resizeObserver = new ResizeObserver(() => map?.resize());
  resizeObserver.observe(element);
  cleanups.push(
    () => themeObserver.disconnect(),
    () => resizeObserver.disconnect(),
  );
}

async function createGlobe(element: HTMLElement) {
  const [maplibre, style] = await Promise.all([loadMapLibre(), globeStyle()]);
  if (isUnmounted) return;
  map = new maplibre.Map({
    container: element,
    style,
    center: START_CENTRE,
    zoom: START_ZOOM,
    minZoom: MIN_ZOOM,
    maxZoom: MAX_ZOOM,
    ...HEX_MAP_OPTIONS,
    attributionControl: { compact: true },
    maxPitch: 0,
    dragRotate: false,
    renderWorldCopies: false,
    pixelRatio: mapPixelRatio(),
  });
  keepGlobeTilesOnWrapJumps(map);
  map.touchZoomRotate.disableRotation();
  map.addControl(new maplibre.NavigationControl({ showCompass: false }), 'bottom-right');
  map.getCanvas().setAttribute('aria-label', 'Globe. Arrow keys turn it, Enter drops the pin in the middle.');
  map.on('click', (event) => pinAt(event.point.x, event.point.y));
  map.on('style.load', draw);
  cleanups.push(tameAttribution(map, element, true));
  followPage(element);
}

watch(() => [props.pin, props.range, props.isPinning], draw);
watch(() => props.nearest, turnToRange);

onMounted(() => {
  if (!hasWebgl2()) emit('unsupported');
  else if (container.value) void createGlobe(container.value);
});

onBeforeUnmount(() => {
  isUnmounted = true;
  cleanups.forEach((cleanup) => cleanup());
  map?.remove();
  map = undefined;
});
</script>

<template>
  <div class="globe" data-testid="noise-globe">
    <div ref="container" class="size-full" role="region" aria-label="Globe" @keydown.enter="pinMiddle"></div>
    <div v-if="isPinning" class="crosshair" aria-hidden="true"></div>
  </div>
</template>

<style scoped>
.globe {
  position: relative;
  overflow: hidden;
  height: min(26rem, 60vh);
  border: 1px solid var(--border);
  border-radius: var(--radius-lg);
  background: var(--bg);
}
/* Shows where Enter pins, only while the globe has the keyboard. */
.crosshair {
  display: none;
  position: absolute;
  top: 50%;
  left: 50%;
  width: 1.25rem;
  height: 1.25rem;
  border: 2px solid var(--accent);
  border-radius: 50%;
  transform: translate(-50%, -50%);
  pointer-events: none;
}
.globe:has(:focus-visible) .crosshair {
  display: block;
}
</style>
