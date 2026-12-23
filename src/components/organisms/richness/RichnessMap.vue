<script setup lang="ts">
/**
 * The richness map: the app's plain basemap with a species group's estimated richness or coverage over it. It picks the
 * hex size for the zoom, loads the baked hexes in view in a worker, and reports what the legend shows.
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
import { openGroups, type GroupClient } from '~/lib/richness/groupClient';
import { VALUES_PER_HEX, type GroupHexes, type GroupView } from '~/lib/richness/groupHexes';
import { tilesIn, type GroupIndex, type HexLevel } from '~/lib/richness/groupMaps';
import { binsFor, hexLevelAt, readingLines, type Measure } from '~/lib/richness/view';
import { currentTheme } from '~/lib/theme';

/** What the map is showing, for the legend. */
export interface ShownHexes {
  level: HexLevel;
  bins: number[];
}

const props = defineProps<{ index: GroupIndex; group: number; peaks: readonly number[]; measure: Measure }>();
const emit = defineEmits<{ show: [shown: ShownHexes]; status: [text: string] }>();

const START = { center: [5, 48] as [number, number], zoom: 2.4 };
const MIN_ZOOM = 1;
const LAYER_ID = 'richness-hexes';

/** The hexes on the map, and each one's place in them. */
interface Drawn extends GroupHexes {
  view: GroupView;
  places: Map<string, number>;
}

const container = ref<HTMLElement>();
const tip = ref<{ left: number; top: number; lines: string[] }>();
let map: MlMap | undefined;
let client: GroupClient | undefined;
let layer: HexValueLayer | undefined;
let drawn: Drawn | undefined;
let stopAttribution: (() => void) | undefined;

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

/** Asks for the chosen group's hexes in view, at the size that suits the zoom. */
function refresh() {
  if (!map) return;
  const level = hexLevelAt(map.getCenter().lat, map.getZoom());
  const bounds = map.getBounds();
  const box = {
    west: bounds.getWest(),
    south: bounds.getSouth(),
    east: bounds.getEast(),
    north: bounds.getNorth(),
  };
  if (client?.ask({ group: props.group, level, tiles: tilesIn(box, level) })) emit('status', 'Loading…');
}

function onHexes(hexes: GroupHexes, view: GroupView) {
  drawn = { ...hexes, view, places: new Map(hexes.cells.map((cell, place) => [cell, place])) };
  draw();
  emit('status', hexes.cells.length ? '' : 'No records of this group here.');
}

/** Puts the loaded hexes on the map, in place of any before them. */
function draw() {
  if (!map || !drawn) return;
  if (map.getLayer(LAYER_ID)) map.removeLayer(LAYER_ID);
  layer = createHexValueLayer(LAYER_ID, drawn.shapes);
  layer.setValues(drawn.values);
  colour();
  map.addLayer(layer, HEX_LAYER);
  tip.value = undefined;
}

function colour() {
  if (!map || !drawn) return;
  const { group, level } = drawn.view;
  const bins = binsFor(props.measure, props.peaks[group]!, level);
  layer?.setLook({
    colours: rampColors().map(parseHexColour),
    bins,
    bare: parseHexColour(token('--text-subtle')),
    opacity: occOpacity(map.getZoom()),
    isCoverage: props.measure === 'coverage',
  });
  emit('show', { level, bins });
}

function onPoint({ lngLat, point }: MapMouseEvent) {
  tip.value = undefined;
  const place = drawn?.places.get(latLngToCell(lngLat.lat, lngLat.lng, drawn.view.level));
  if (!drawn || place === undefined) return;
  const at = place * VALUES_PER_HEX;
  const [richness, coverage, firmness, records] = drawn.values.subarray(at, at + VALUES_PER_HEX) as unknown as [
    number,
    number,
    number,
    number,
  ];
  const lines = readingLines({ richness, coverage, firmness, records, found: drawn.found[place]! });
  tip.value = { left: point.x, top: point.y, lines };
}

async function onTheme() {
  const style = await mapStyle();
  map?.once('style.load', draw);
  map?.setStyle(style, { diff: false });
}

/** Loads MapLibre and opens the map. */
async function openMap(holder: HTMLElement) {
  const [maplibre, worker, style] = await Promise.all([
    import('maplibre-gl'),
    // Bundled, MapLibre can't find its own worker.
    import('maplibre-gl/dist/maplibre-gl-worker.mjs?url'),
    mapStyle(),
  ]);
  maplibre.setWorkerUrl(worker.default);
  const opened = new maplibre.Map({
    container: holder,
    style,
    ...START,
    minZoom: MIN_ZOOM,
    maxPitch: 0,
    dragRotate: false,
    renderWorldCopies: false,
    attributionControl: { compact: true },
  });
  opened.touchZoomRotate.disableRotation();
  opened.addControl(new maplibre.NavigationControl({ showCompass: false }), 'bottom-right');
  opened.getCanvas().setAttribute('aria-label', 'Map of estimated species. Arrow keys pan, plus and minus zoom.');
  return opened;
}

onMounted(async () => {
  map = await openMap(container.value!);
  const worker = new Worker(new URL('../../../lib/richness/groupHexes.worker.ts', import.meta.url), { type: 'module' });
  const onFail = () =>
    emit('status', 'These hexagons couldn’t be loaded. Move the map, or reload the page, to try again.');
  client = openGroups(worker, props.index, { onHexes, onFail });
  stopAttribution = tameAttribution(map, container.value!, window.matchMedia(NO_RAIL_QUERY).matches);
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
  client?.stop();
  map?.remove();
  map = undefined;
});

watch(() => props.group, refresh);
watch(() => props.measure, colour);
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
