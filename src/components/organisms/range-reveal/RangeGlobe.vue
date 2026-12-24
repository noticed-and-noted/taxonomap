<script setup lang="ts">
/**
 * The game's globe: one species' hexes on the viewer's basemap, turned to the middle of its records. It draws as the
 * map page does (occLayer), but has nothing to hover or click, so it never says whose records they are.
 */
import 'maplibre-gl/dist/maplibre-gl.css';
import type { Map as MlMap } from 'maplibre-gl';
import { onBeforeUnmount, onMounted, ref, watch } from 'vue';
import SkeletonBlock from '~/components/atoms/SkeletonBlock.vue';
import { SHEET_QUERY } from '~/lib/breakpoints';
import { tameAttribution } from '~/lib/map/attribution';
import { HEX_MAP_OPTIONS } from '~/lib/map/hexSource';
import { warmHexDecoder } from '~/lib/map/hexDecoder';
import { readMapColors } from '~/lib/map/mapColors';
import { hasWebgl2, loadMapLibre } from '~/lib/map/mapLibre';
import { createOccLayer, type OccLayer, type OccLayerOptions } from '~/lib/map/occLayer';
import { buildStyle, EMPTY, occOpacityPaint, paintHexLayer, shownHexSlot } from '~/lib/map/style';
import { recordsView } from '~/lib/map/taxonView';
import { densityPeak } from '~/lib/ramp';
import { currentTheme } from '~/lib/theme';
import { $basemap } from '~/stores/explorer';
import { $hexOpacity } from '~/stores/hex-opacity';
import { $ramp } from '~/stores/ramp';
import { $reading, mapPixelRatio, prefersReducedMotion } from '~/stores/reading';

const props = defineProps<{ taxonKey: number }>();

/** As the map page's: below this the grid's one tile wraps onto itself. */
const MIN_ZOOM = 1;
/** The world's width in px at zoom 0, whose globe is this over pi across. */
const WORLD_PX = 512;
/** How much of the frame's shorter side the globe spans as it opens; over 1 crops its rim, for larger hexes. */
const GLOBE_FILL = 1.15;
/** The most it may span: at the least zoom a polar species' globe is drawn far larger than a phone's frame. */
const MAX_GLOBE_FILL = 1.4;
const TURN_MS = 900;
const MAP_LABEL =
  'Globe of the places where today’s species has been recorded. Drag or use the arrow keys to turn it, and plus and minus to zoom.';

const container = ref<HTMLDivElement>();
const isUnsupported = ref(false);
const isLoading = ref(true);
const hasFailed = ref(false);

let map: MlMap | undefined;
let layer: OccLayer | undefined;
let peak: number | null = null;
let onSpecies: () => void = () => undefined;
let isUnmounted = false;
const cleanups: (() => void)[] = [];

/** Colours the hexes for the busiest cell loaded, so a little-recorded species shows its pattern too. */
function paintHexes() {
  if (!map) return;
  paintHexLayer(map, { isShare: false, recordScale: null, peak, minRecords: null });
  const shown = shownHexSlot(map);
  if (shown) map.setPaintProperty(shown.layer, 'fill-opacity', occOpacityPaint($hexOpacity.get()));
}

function fitColours(totals: number[], level: number, known: number | null) {
  peak = densityPeak(totals, level, known);
  paintHexes();
}

const layerOptions: OccLayerOptions = {
  filter: () => ({ taxonKey: props.taxonKey }),
  listenFilter: (onChange) => {
    onSpecies = onChange;
    return () => (onSpecies = () => undefined);
  },
  onCells: (totals, level) => fitColours(totals, level, null),
  onMoreCells: (totals, level) => fitColours(totals, level, peak),
  onLevel: () => undefined,
  onProgress: (done, total) => (isLoading.value = done < total),
  onFailed: () => {
    isLoading.value = false;
    hasFailed.value = true;
  },
};

const currentStyle = () =>
  buildStyle($basemap.get(), currentTheme(), readMapColors(), {
    hexes: layer?.tiles() ?? null,
    selected: EMPTY,
    near: EMPTY,
  });

/** Counts the styles asked for, so a slow one never replaces a later choice. */
let styleRequest = 0;
async function restyle() {
  const request = ++styleRequest;
  const style = await currentStyle();
  if (!isUnmounted && request === styleRequest) map?.setStyle(style, { diff: false });
}

/** A globe's width in px at zoom 0, centred on the equator. */
const EQUATOR_GLOBE_PX = WORLD_PX / Math.PI;
const DEGREES_PER_RADIAN = 180 / Math.PI;
const shorterSide = (element: HTMLElement) => Math.min(element.clientWidth, element.clientHeight);

/** The latitude to centre on: the species' own, or as near it as leaves the globe small enough for the frame. */
function openingLatitude(element: HTMLElement, lat: number): number {
  const leastCosine = (EQUATOR_GLOBE_PX * 2 ** MIN_ZOOM) / (shorterSide(element) * MAX_GLOBE_FILL);
  const furthest = Math.acos(Math.min(1, leastCosine)) * DEGREES_PER_RADIAN;
  return Math.max(-furthest, Math.min(furthest, lat));
}

/** The zoom at which the globe about fills the frame, wherever it is centred: MapLibre draws it larger near a pole. */
function openingZoom(element: HTMLElement, lat: number): number {
  const wantedPx = shorterSide(element) * GLOBE_FILL;
  const globePx = EQUATOR_GLOBE_PX / Math.cos(lat / DEGREES_PER_RADIAN);
  return Math.max(MIN_ZOOM, Math.log2(wantedPx / globePx));
}

/** Turns the globe to the middle of the species' records. */
async function turnToRecords(duration: number) {
  const { taxonKey } = props;
  // Swallowed: the globe stays as it is, and the player can turn it.
  const view = await recordsView({ taxonKey }).catch(() => null);
  if (!view || !map || !container.value || taxonKey !== props.taxonKey) return;
  const [lng] = view.centre;
  const lat = openingLatitude(container.value, view.centre[1]);
  const zoom = openingZoom(container.value, lat);
  map.easeTo({ center: [lng, lat], zoom, duration: prefersReducedMotion() ? 0 : duration, essential: false });
}

/** Keeps the map in step with its size, the theme and the viewer's map settings. */
function listenToPage(element: HTMLElement) {
  const resizeObserver = new ResizeObserver(() => map?.resize());
  resizeObserver.observe(element);
  const themeObserver = new MutationObserver(() => void restyle());
  themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  cleanups.push(
    () => resizeObserver.disconnect(),
    () => themeObserver.disconnect(),
    $ramp.listen(paintHexes),
    $hexOpacity.listen(paintHexes),
    $basemap.listen(() => void restyle()),
    $reading.listen(() => map?.setPixelRatio(mapPixelRatio())),
  );
}

onMounted(async () => {
  if (!hasWebgl2()) {
    isUnsupported.value = true;
    return;
  }
  warmHexDecoder();
  const [maplibre, style] = await Promise.all([loadMapLibre(), currentStyle()]);
  const element = container.value;
  if (isUnmounted || !element) return;
  map = new maplibre.Map({
    container: element,
    style,
    zoom: openingZoom(element, 0),
    minZoom: MIN_ZOOM,
    ...HEX_MAP_OPTIONS,
    attributionControl: { compact: true },
    maxPitch: 0,
    dragRotate: false,
    renderWorldCopies: false,
    pixelRatio: mapPixelRatio(),
  });
  map.addControl(new maplibre.NavigationControl({ showCompass: false }), 'bottom-right');
  map.touchZoomRotate.disableRotation();
  map.getCanvas().setAttribute('aria-label', MAP_LABEL);
  layer = createOccLayer(map, layerOptions);
  cleanups.push(() => layer?.destroy(), tameAttribution(map, element, window.matchMedia(SHEET_QUERY).matches));
  map.on('style.load', paintHexes);
  // A turn planned before the first style loads is measured on the flat map.
  map.once('style.load', () => void turnToRecords(0));
  listenToPage(element);
});

watch(
  () => props.taxonKey,
  () => {
    hasFailed.value = false;
    onSpecies();
    void turnToRecords(TURN_MS);
  },
);

onBeforeUnmount(() => {
  isUnmounted = true;
  cleanups.forEach((cleanup) => cleanup());
  map?.remove();
  map = undefined;
});
</script>

<template>
  <!-- map-canvas: MapCanvas's styles for MapLibre's own controls, which AppShell always loads. -->
  <div class="map-canvas relative overflow-hidden" data-testid="range-globe">
    <div v-if="isUnsupported" class="grid size-full place-items-center p-6 text-center text-sm text-muted">
      <p class="max-w-sm">
        This browser can’t draw the globe, as it needs WebGL. You can still play from the hints: skip a turn to open the
        first, which says where the species has been recorded.
      </p>
    </div>
    <div v-else ref="container" class="size-full"></div>
    <SkeletonBlock
      v-if="isLoading && !isUnsupported"
      class="note"
      width="7rem"
      height="0.25rem"
      rounded="full"
      label="Loading the globe"
    />
    <p
      v-if="hasFailed"
      class="note rounded-md border border-border bg-surface px-3 py-2 text-sm text-muted"
      role="alert"
    >
      The map couldn’t load from GBIF. Reload to try again.
    </p>
  </div>
</template>

<style scoped>
.note {
  position: absolute;
  top: 0.75rem;
  left: 50%;
  translate: -50%;
}
</style>
