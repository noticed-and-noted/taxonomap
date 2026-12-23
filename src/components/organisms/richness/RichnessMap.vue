<script setup lang="ts">
/**
 * The richness prototype's map: the app's plain basemap with estimated richness or coverage over it. It picks the hex
 * size for the zoom, loads that grid in a worker, and reports what the legend shows.
 */
import 'maplibre-gl/dist/maplibre-gl.css';
import { latLngToCell } from 'h3-js';
import type { Map as MlMap, MapMouseEvent } from 'maplibre-gl';
import { onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { NO_RAIL_QUERY } from '~/lib/breakpoints';
import { tameAttribution } from '~/lib/map/attribution';
import { createHexValueLayer, parseHexColour, type HexValueLayer } from '~/lib/map/hexValueLayer';
import { buildStyle, EMPTY, HEX_LAYER, occOpacity } from '~/lib/map/style';
import { rampColors } from '~/lib/ramp';
import { openGrid, type GridClient, type LoadedGrid } from '~/lib/richness/gridClient';
import { VALUES_PER_CELL, type GridAnswer, type GridBox } from '~/lib/richness/gridSession';
import type { CountFilter } from '~/lib/richness/monthlyCounts';
import {
  binsFor,
  GRID_FILES,
  hexLevelAt,
  readingLines,
  richnessPeak,
  SPECIES_COUNT,
  type HexLevel,
  type Measure,
} from '~/lib/richness/view';
import { currentTheme } from '~/lib/theme';

/** What the map is showing, for the legend. */
export interface ShownHexes {
  level: HexLevel;
  bins: number[];
}

const props = defineProps<{ filter: CountFilter; measure: Measure }>();
const emit = defineEmits<{ show: [shown: ShownHexes]; status: [text: string] }>();

const START = { center: [5, 48] as [number, number], zoom: 2.4 };
const MIN_ZOOM = 1;
/** How far past the view's edges to estimate first, as a share of the view. */
const VIEW_MARGIN = 0.1;
const WHOLE_WORLD: GridBox = { west: -180, south: -90, east: 180, north: 90 };
const LAYER_ID = 'richness-hexes';
const FULL_WIDTH = 360;

/** One hex size's data, and its newest answer. */
interface Grid {
  level: HexLevel;
  client: GridClient;
  loaded?: LoadedGrid;
  places?: Map<string, number>;
  answer?: GridAnswer;
}

const container = ref<HTMLElement>();
const tip = ref<{ left: number; top: number; lines: string[] }>();
const grids = new Map<HexLevel, Grid>();
let map: MlMap | undefined;
let layer: HexValueLayer | undefined;
let shownLevel: HexLevel | undefined;
let stopAttribution: (() => void) | undefined;
/** The richness the colours are fitted to, and the filter that set it: a zoom keeps a place's colour. */
let fitted: { filter: CountFilter; peak: number } | undefined;

const token = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

function mapStyle() {
  const colors = {
    accent: token('--accent'),
    accentContrast: token('--accent-contrast'),
    bg: token('--bg'),
    land: token('--map-land'),
    text: token('--text'),
  };
  return buildStyle('plain', currentTheme(), colors, { hexes: EMPTY, level: 0, selected: EMPTY, near: EMPTY });
}

function wantedLevel(): HexLevel {
  const { lng, lat } = map!.getCenter();
  return hexLevelAt({ lng, lat, zoom: map!.getZoom() });
}

/** The view and a little more on each side. */
function paddedView(): GridBox {
  const [[west, south], [east, north]] = map!.getBounds().toArray() as [[number, number], [number, number]];
  const across = (east - west) * VIEW_MARGIN;
  const up = (north - south) * VIEW_MARGIN;
  if (east - west + 2 * across >= FULL_WIDTH) return WHOLE_WORLD;
  return { west: west - across, south: south - up, east: east + across, north: north + up };
}

function openLevel(level: HexLevel): Grid {
  const worker = new Worker(new URL('../../../lib/richness/richness.worker.ts', import.meta.url), { type: 'module' });
  const client = openGrid(worker, GRID_FILES[level], SPECIES_COUNT, {
    onLoad: (loaded) => {
      grid.loaded = loaded;
      grid.places = new Map(loaded.cells.map((cell, place) => [cell, place]));
    },
    onAnswer: (answer, filter) => {
      grid.answer = answer;
      fitColours(level, answer, filter);
      if (level === wantedLevel()) showGrid(grid);
    },
    onFail: () => emit('status', 'The bird data couldn’t be loaded. Reload the page to try again.'),
  });
  const grid: Grid = { level, client };
  grids.set(level, grid);
  return grid;
}

function fitColours(level: HexLevel, { values, isWhole }: GridAnswer, filter: CountFilter) {
  // The first answer for a filter sets the colours; the rest of its grid may refine them, a finer grid may not.
  if (fitted?.filter === filter && !(isWhole && level === shownLevel)) return;
  fitted = { filter, peak: richnessPeak(values, VALUES_PER_CELL, level) };
}

/** Shows the hexes for the zoom, and asks for the current filter's. */
function refresh() {
  if (!map) return;
  const level = wantedLevel();
  const grid = grids.get(level) ?? openLevel(level);
  if (!grid.loaded) emit('status', 'Loading bird records…');
  else if (level !== shownLevel && grid.answer) showGrid(grid);
  grid.client.ask(props.filter, paddedView());
}

/** Draws a grid's newest answer, adding its layer if another's is up. */
function showGrid({ level, loaded, answer }: Grid) {
  if (!map || !loaded || !answer || !fitted) return;
  if (level !== shownLevel || !map.getLayer(LAYER_ID)) {
    if (map.getLayer(LAYER_ID)) map.removeLayer(LAYER_ID);
    layer = createHexValueLayer(LAYER_ID, loaded.shapes);
    map.addLayer(layer, HEX_LAYER);
    shownLevel = level;
  }
  const bins = binsFor(props.measure, fitted.peak, level);
  layer!.setLook({
    colours: rampColors().map(parseHexColour),
    bins,
    bare: parseHexColour(token('--text-subtle')),
    opacity: occOpacity(map.getZoom()),
    isCoverage: props.measure === 'coverage',
  });
  layer!.setValues(answer.values);
  tip.value = undefined;
  emit('show', { level, bins });
  emit('status', '');
}

function redraw() {
  const grid = shownLevel && grids.get(shownLevel);
  if (grid) showGrid(grid);
}

function onPoint({ lngLat, point }: MapMouseEvent) {
  const grid = shownLevel && grids.get(shownLevel);
  const place = grid && grid.places?.get(latLngToCell(lngLat.lat, lngLat.lng, grid.level));
  tip.value = undefined;
  if (!grid || place === undefined || !grid.answer) return;
  const at = place * VALUES_PER_CELL;
  const [richness = 0, coverage = 0, depth = 0, records = 0] = grid.answer.values.subarray(at, at + VALUES_PER_CELL);
  if (records === 0) return;
  const lines = readingLines({ richness, coverage, depth, records, found: grid.answer.found[place]! });
  tip.value = { left: point.x, top: point.y, lines };
}

async function onTheme() {
  const style = await mapStyle();
  map?.once('style.load', redraw);
  map?.setStyle(style, { diff: false });
}

onMounted(async () => {
  const [maplibre, worker, style] = await Promise.all([
    import('maplibre-gl'),
    // Bundled, MapLibre can't find its own worker.
    import('maplibre-gl/dist/maplibre-gl-worker.mjs?url'),
    mapStyle(),
  ]);
  if (!container.value) return;
  maplibre.setWorkerUrl(worker.default);
  map = new maplibre.Map({
    container: container.value,
    style,
    ...START,
    minZoom: MIN_ZOOM,
    maxPitch: 0,
    dragRotate: false,
    renderWorldCopies: false,
    attributionControl: { compact: true },
  });
  map.touchZoomRotate.disableRotation();
  map.addControl(new maplibre.NavigationControl({ showCompass: false }), 'bottom-right');
  stopAttribution = tameAttribution(map, container.value, window.matchMedia(NO_RAIL_QUERY).matches);
  map.getCanvas().setAttribute('aria-label', 'Map of estimated bird species. Arrow keys pan, plus and minus zoom.');
  map.on('load', refresh);
  map.on('moveend', refresh);
  map.on('mousemove', onPoint);
  map.on('click', onPoint);
  map.on('mouseout', () => (tip.value = undefined));
  document.addEventListener('themechange', onTheme);
});

onBeforeUnmount(() => {
  document.removeEventListener('themechange', onTheme);
  stopAttribution?.();
  grids.forEach((grid) => grid.client.stop());
  map?.remove();
  map = undefined;
});

watch(() => props.filter, refresh);
watch(() => props.measure, redraw);
</script>

<template>
  <div class="richness-map">
    <div ref="container" class="size-full"></div>
    <div v-if="tip" class="tip" :style="{ left: `${tip.left}px`, top: `${tip.top}px` }" data-testid="richness-tip">
      <p v-for="line in tip.lines" :key="line">{{ line }}</p>
    </div>
  </div>
</template>

<style scoped>
.richness-map {
  position: absolute;
  inset: 0;
  overflow: clip;
  background: var(--bg);
}
/* Over the pointer, and never under a finger. */
.tip {
  position: absolute;
  transform: translate(-50%, calc(-100% - 0.75rem));
  width: max-content;
  max-width: 16rem;
  padding: 0.5rem 0.75rem;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  background: var(--surface);
  box-shadow: var(--shadow);
  font-size: 0.75rem;
  color: var(--text-muted);
  pointer-events: none;
}
.tip p:first-child {
  font-size: 0.875rem;
  color: var(--text);
}
</style>

<style>
/* MapLibre's own controls, so unscoped: in the theme's colours. */
.richness-map .maplibregl-ctrl-group {
  overflow: hidden;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  background: var(--surface);
  box-shadow: var(--shadow);
}
.richness-map .maplibregl-ctrl-group button {
  width: 2.75rem;
  height: 2.75rem;
}
.richness-map .maplibregl-ctrl-group button + button {
  border-top-color: var(--border);
}
.richness-map .maplibregl-ctrl-group button:hover {
  background: var(--surface-2);
}
.richness-map .maplibregl-ctrl-attrib.maplibregl-compact {
  background: var(--surface);
  color: var(--text-muted);
}
.richness-map .maplibregl-ctrl-attrib a {
  color: var(--text);
}
[data-theme='dark'] .richness-map .maplibregl-ctrl-icon,
[data-theme='dark'] .richness-map .maplibregl-ctrl-attrib-button {
  filter: invert(1);
}
[data-theme='dark'] .richness-map .maplibregl-ctrl-attrib-button {
  background-color: transparent;
}
</style>
