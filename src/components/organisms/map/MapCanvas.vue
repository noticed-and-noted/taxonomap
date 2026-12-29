<script setup lang="ts">
/**
 * The persisted map island (client:only). MapLibre as a globe or flat ($mapShape),
 * a basemap, and GBIF hex-density cells (occLayer) styled client-side so the
 * legend matches exactly and cells can be queried on click.
 *
 * All state flows through Nano Stores (URL-synced), so other islands
 * (overlay, omnibox, panel) drive it without importing it.
 */
import 'maplibre-gl/dist/maplibre-gl.css';
// MapLibre derives its worker URL from import.meta.url, which breaks once
// bundled; ship the self-contained worker as an asset instead.
import mapWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import { useStore } from '@nanostores/vue';
import type { GeoJSONSource, Map as MlMap, MapMouseEvent, StyleSpecification } from 'maplibre-gl';
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue';
import { createChangeCounter, knownChange, type CellChange } from '~/lib/analyse/cellChange';
import { SHEET_QUERY } from '~/lib/breakpoints';
import { compact, MONTHS, pluralise } from '~/lib/format';
import type { OccurrenceFilter } from '~/lib/gbif';
import { createDrawnItems, type DrawnItems } from '~/lib/map/drawnMap';
import { createHoverCounter, hasKnownEmpty, knownCount } from '~/lib/map/cellCounts';
import { busiestInView, coveredEdges, ringBox } from '~/lib/map/chrome';
import { globeFillsFromZoom } from '~/lib/map/globeView';
import { keepGlobeTilesOnWrapJumps } from '~/lib/map/globeWrap';
import { hexCentre, zoomPastLevel, type Hex } from '~/lib/map/occGrid';
import { spreadLevel } from '~/lib/analyse/spread';
import { tameAttribution } from '~/lib/map/attribution';
import { easeToPoint, flyMap, flyToBounds } from '~/lib/map/camera';
import { createOccLayer, type OccLayer, type OccLayerOptions } from '~/lib/map/occLayer';
import { dotSquare } from '~/lib/map/dotSquare';
import { answerDotTile, DOT_PROTOCOL } from '~/lib/map/dotTiles';
import { readMapColors } from '~/lib/map/mapColors';
import { PIN_CURSOR } from '~/lib/map/pinCursors';
import { answerHexTile, HEX_MAP_OPTIONS, HEX_PROTOCOL } from '~/lib/map/hexSource';
import { warmHexDecoder } from '~/lib/map/hexDecoder';
import { createRecordFit } from '~/lib/map/recordFit';
import { createLocateControl } from '~/lib/map/locateControl';
import { sizeRecordLayers, zoomShowingArea } from '~/lib/map/recordZoom';
import { applyMapShape, createShapeControl, projectionOf } from '~/lib/map/mapShape';
import { hasCellInView, pointOf, viewBounds } from '~/lib/map/screen';
import { drawSpreadCells } from '~/lib/map/spreadSource';
import {
  atmosphereBlend,
  buildStyle,
  drawOverlay,
  EMPTY,
  geometryOf,
  nearGeoJson,
  occOpacityPaint,
  paintHexLayer,
  selectedGeoJson,
  setHexesVisible,
  shownHexSlot,
  showOverlay,
  SPREAD_LAYER,
  spreadFillColor,
} from '~/lib/map/style';
import { currentTheme } from '~/lib/theme';
import type { GridHex } from '~/lib/richness/hexGrid';
import type { ScreenBox } from '~/lib/tour';
import { $draft, clearSelection, finishDraft, pickHex, pickPlace } from '~/stores/drawn';
import {
  $basemap,
  clearHexSelection,
  type HexPoint,
  $mapView,
  type MapView,
  $panel,
  sameView,
  $selectedHex,
} from '~/stores/explorer';
import { RECORDING_LABELS, speciesCountText } from '~/lib/stats/wording';
import { formatFineShare, formatRate, formatShare } from '~/lib/analyse/effort';
import { densityPeak } from '~/lib/ramp';
import {
  $analyseFilter,
  $bakedMapsDrawn,
  $fitsColours,
  $mapBaseline,
  $mapFilter,
  $mapPrevious,
  $mapUpcoming,
  $richnessDrawsMap,
} from '~/stores/map-filter';
import { $dotsDrawMap } from '~/stores/dots';
import { $richnessMap, pickRichnessHex } from '~/stores/richness';
import { $gisSheet, $hoveredHex } from '~/stores/gis';
import { $migrationMinRecords, $migrationRecordScale } from '~/stores/migration';
import {
  $spreadCells,
  $spreadDrawsMap,
  $spreadLevel,
  $spreadMap,
  $spreadViewTiles,
  $spreadYear,
} from '~/stores/spread';
import {
  $analyseGroup,
  $analyseMinRecords,
  $analysePlaying,
  $analyseYears,
  $spreadHeat,
  yearsIncluded,
} from '~/stores/analyse';
import { createSpreadCellCounter, liveChange, liveTipProperties, loadLiveSpreadCell } from '~/stores/spread-cell';
import { exploreAnalyseCell } from '~/stores/analyse-explore';
import { $analyseCellPinned, $analyseCellPoint, $analysePanelOpen, $mode } from '~/stores/mode';
import {
  $busiestHexBox,
  $busiestHexRequest,
  $shareSource,
  $flyTo,
  $densityPeak,
  $gridLevel,
  $hexGeometry,
  $ratedRing,
  type HexGeometry,
  $mapBounds,
  $mapLoad,
  $mapMode,
  $mapUnsupported,
  $recordPlace,
  $tilesFailed,
  $viewCheck,
  noteTileFailure,
  setTileProgress,
} from '~/stores/map-messages';
import { flyToLinkedTaxa } from '~/stores/fly-to-taxa';
import { $locateFailure, flyToLocation } from '~/stores/fly-to-location';
import { $nearAt, $nearRadius, setNearLocation } from '~/stores/near';
import { $lightboxOpen } from '~/stores/lightbox';
import { $hdrDraws, $hdrStyle } from '~/stores/hdr';
import { $hexOpacity } from '~/stores/hex-opacity';
import { $mapShape, isMapFlat, type MapShape, setMapShape } from '~/stores/map-shape';
import { $isMapOnly, followFullscreen, pressViewKey } from '~/stores/map-view-mode';
import { $ramp } from '~/stores/ramp';
import { $reading, mapPixelRatio, prefersReducedMotion } from '~/stores/reading';
import UiIcon from '~/components/atoms/UiIcon.vue';
import RecordChange from '~/components/molecules/RecordChange.vue';
import AnalyseCellTip from './AnalyseCellTip.vue';
import { drawDots, type DotsDrawing } from './drawDots';
import { drawGis, type GisDrawing } from './drawGis';
import { drawHdr } from './drawHdr';
import { drawRichness, type RichnessDrawing } from './drawRichness';
import GisMarks from './GisMarks.vue';
import ShowControlsButton from './ShowControlsButton.vue';
import WebglNotice from './WebglNotice.vue';

const container = ref<HTMLDivElement>();
const unsupported = useStore($mapUnsupported);
const isMapOnly = useStore($isMapOnly);
/** Hidden, the canvas drops out of the page's drawing, so zooming a photo doesn't redraw it too. */
const isLightboxOpen = useStore($lightboxOpen);
/** A species is being analysed, so a click on a cell pins its details. */
const analyseFilter = useStore($analyseFilter);

/** A point on the map canvas, in CSS pixels. */
type ScreenPoint = { x: number; y: number };
/** A place on the globe. */
type LngLatPoint = { lng: number; lat: number };

/** Where a pinned Analyse tip's cell opens in Explore. */
interface ExploreTarget {
  geometry: HexGeometry;
  point: HexPoint;
}

/** The tip for the cell under the pointer. */
interface CellTip {
  x: number;
  y: number;
  text: string;
  /** A second line; Richness's step on the recording scale. */
  detail?: string;
  /** The cell's WKT; a Spread or Richness cell's id. */
  wkt: string;
  /** Analyse: how the cell's records changed since the step before; null where there is no step before. */
  change?: CellChange | null;
  /** Analyse: set once a click pins the tip, which then offers the cell in Explore. */
  pinned?: ExploreTarget;
}

const tooltip = ref<CellTip | null>(null);

/** Phones show a pinned tip's details in Analyse's sheet rather than over the map. */
const isTipInSheet = ref(false);

watch(
  () => Boolean(tooltip.value?.pinned),
  (isPinned) => $analyseCellPinned.set(isPinned),
);
watch(
  () => tooltip.value?.pinned?.point ?? null,
  (point) => $analyseCellPoint.set(point && [point[0], point[1]]),
);

/** Room kept from the map's sides for a pinned tip's centre: half its width and a margin. */
const PINNED_EDGE_PX = 136;

/** A pinned tip opens below its cell in the map's top half, so its full height fits. */
const isPinnedBelow = computed(() => !!tooltip.value && tooltip.value.y < (container.value?.clientHeight ?? 0) / 2);

/** A pinned tip's centre, kept clear of the map's sides. */
const pinnedLeft = computed(() => {
  const width = container.value?.clientWidth ?? 0;
  const pointerX = tooltip.value?.x ?? 0;
  return Math.min(Math.max(pointerX, PINNED_EDGE_PX), Math.max(width - PINNED_EDGE_PX, PINNED_EDGE_PX));
});

const FLOATING_TIP_CLASS =
  'pointer-events-auto absolute z-10 w-64 -translate-x-1/2 overflow-hidden rounded-lg border border-border bg-surface text-text shadow-panel';

/** A pinned tip fills the phone sheet, or floats by its cell, above or below it. */
const pinnedTipClass = computed(() => {
  if (isTipInSheet.value) return 'text-text';
  return [FLOATING_TIP_CLASS, isPinnedBelow.value ? 'translate-y-2' : '-translate-y-[calc(100%+0.5rem)]'];
});

let map: MlMap | undefined;
/** The map once it has been made, for what is placed over it. */
const drawnOver = shallowRef<MlMap>();
const mode = useStore($mode);
let occurrenceLayer: OccLayer | undefined;
let drawnItems: DrawnItems | undefined;
let richness: RichnessDrawing | undefined;
let dots: DotsDrawing | undefined;
let gis: GisDrawing | undefined;
const cleanups: (() => void)[] = [];

// MapLibre 6 renders with WebGL2 only; without it the constructor throws.
const hasWebgl2 = () => Boolean(document.createElement('canvas').getContext('webgl2'));

const hasSheetLayout = () => window.matchMedia(SHEET_QUERY).matches;
const theme = (): 'dark' | 'light' => (document.documentElement.dataset['theme'] === 'light' ? 'light' : 'dark');

/** The "near me" pin and circle, shown only while the map is in pin mode. */
const nearData = () => nearGeoJson($mapMode.get() === 'pin' ? $nearAt.get() : null, $nearRadius.get());

/** Replace a GeoJSON source's data, if the style has that source yet. */
function setData(source: string, data: GeoJSON.FeatureCollection) {
  if (map) drawOverlay(map, source, data);
}

/** Turns the globe's rim glow off for the zooms where the rim is outside this size of canvas. */
function trimAtmosphere() {
  if (!map?.getLayer(SPREAD_LAYER) || !map.getCanvas().clientHeight) return;
  // The HDR mode draws its own, or none.
  const blend = $hdrDraws.get() ? 0 : atmosphereBlend(globeFillsFromZoom(map));
  map.setSky({ ...map.getSky(), 'atmosphere-blend': blend });
}

/** Below this the grid drops to level 0, whose single tile wraps onto itself and GBIF's cells overlap at the antimeridian. */
const MIN_ZOOM = 1;

/** Colour the hexes at the viewer's opacity, hiding those below Migration's minimum. */
function paintHexes() {
  if (!map) return;
  paintHexLayer(map, {
    // Compared with a baseline, cells are coloured by their share of its records rather than their own count.
    isShare: $mapBaseline.get() !== null,
    recordScale: $migrationRecordScale.get(),
    peak: $densityPeak.get(),
    minRecords: $migrationMinRecords.get(),
  });
  const opacity = occOpacityPaint($hexOpacity.get());
  const shownHexes = shownHexSlot(map);
  if (shownHexes) map.setPaintProperty(shownHexes.layer, 'fill-opacity', opacity);
  if (!map.getLayer(SPREAD_LAYER)) return;
  map.setPaintProperty(SPREAD_LAYER, 'fill-color', spreadFillColor(currentTheme(), $spreadLevel.get()));
  map.setPaintProperty(SPREAD_LAYER, 'fill-opacity', opacity);
}

/** Spread's cells in place of the occurrence hexes while Analyse's Spread view has them; the hexes otherwise, but on Richness, the dots and in GIS. */
function drawSpread(collection = $spreadMap.get()) {
  const source = map?.getSource('spread') as GeoJSONSource | undefined;
  if (source) drawSpreadCells(source, collection ?? EMPTY);
  if (map) setHexesVisible(map, !collection && !$bakedMapsDrawn.get() && !$dotsDrawMap.get());
  // On those it shows empty: MapLibre credits only the sources it shows, and those hexagons are GBIF's records too.
  if (map) showOverlay(map, 'spread', Boolean(collection) || $bakedMapsDrawn.get());
  // A new year or setting keeps a pinned Spread tip open, brought up to date.
  if (collection && tooltip.value?.pinned) refreshPinnedTip(tooltip.value);
  else clearHover();
}

/** Shows the map's loading ring while MapLibre's worker re-tiles Spread's cells for a new map type. */
function showSpreadRedraw() {
  if (!map || !$spreadDrawsMap.get()) return;
  $mapLoad.set({ loading: true, done: 0, total: 0 });
  map.once('idle', () => $mapLoad.set({ loading: false, done: 0, total: 0 }));
}

/**
 * Fits the colour bins to the busiest cell while filters are on.
 * @param known The peak of the cells already drawn; null for a new set.
 */
function fitColours(totals: number[], level: number, known: number | null) {
  $densityPeak.set($fitsColours.get() ? densityPeak(totals, level, known) : null);
}

/** What the map outlines for the panel: the picked cell, its open record and the hexagon its stats rate; nothing on Richness and in GIS, which outline their own. */
function selectedData() {
  if ($bakedMapsDrawn.get()) return EMPTY;
  return selectedGeoJson($hexGeometry.get(), $recordPlace.get(), $ratedRing.get());
}

/**
 * Push the current overlay data into a freshly loaded style. A style is built
 * from the stores, then loads asynchronously; a store change in between (near
 * me switching to pin mode on a reload, say) finds no source and would be lost.
 */
function syncOverlays() {
  // The shape may have changed while the style loaded.
  if (map) applyMapShape(map, $mapShape.get());
  paintHexes();
  setData('selected', selectedData());
  setData('near', nearData());
  setData('drawn', drawnItems?.data() ?? EMPTY);
  drawSpread();
  sizeRecordPlace();
  trimAtmosphere();
}

/** The viewer's choices a style is built from, as one comparable value. */
const currentStyleChoice = () => `${shownBasemap()} ${theme()} ${Object.values($hdrStyle.get()).join(' ')}`;

/** The basemap to draw: the HDR mode's black map is the plain one, whichever is picked. */
const shownBasemap = () => ($hdrStyle.get().isNight ? 'plain' : $basemap.get());

async function styleFor(): Promise<StyleSpecification> {
  const style = await buildStyle(shownBasemap(), theme(), readMapColors(theme(), $hdrStyle.get()), {
    hexes: occurrenceLayer?.tiles() ?? null,
    selected: selectedData(),
    near: nearData(),
  });
  return { ...style, projection: projectionOf($mapShape.get()) };
}

/**
 * Whether a screen point misses the globe (space around it at low zoom).
 * There, unproject snaps to the horizon, so the point does not round-trip.
 */
function offGlobe(point: ScreenPoint): boolean {
  if (!map) return true;
  const back = map.project(map.unproject([point.x, point.y]));
  return Math.hypot(back.x - point.x, back.y - point.y) > 1;
}

/** The drawn hex cell under a screen point, if any: Migration's hidden cells (see `paintHexLayer`) don't count. */
function hexAt(point: ScreenPoint): Hex | undefined {
  if (!map || !occurrenceLayer || offGlobe(point)) return undefined;
  const lngLat = map.unproject([point.x, point.y]).wrap();
  const hex = occurrenceLayer.cellAt([lngLat.lng, lngLat.lat]);
  const minRecords = $migrationMinRecords.get();
  return hex && minRecords !== null && hex.properties.total < minRecords ? undefined : hex;
}

function selectAt(point: ScreenPoint, lngLat: LngLatPoint) {
  if ($dotsDrawMap.get()) {
    selectDot(point);
    return;
  }
  const feature = hexAt(point);
  const geometry = feature && geometryOf(feature);
  if (!geometry) {
    clearHexSelection();
    return;
  }
  $hexGeometry.set(geometry);
  $selectedHex.set(hexPoint(lngLat.lng, lngLat.lat, feature.properties.level));
  $panel.set('hex');
}

/** Lists the records of the dot at a point, or drops the picked one. */
function selectDot(point: ScreenPoint) {
  const dot = dots?.dotAt(point);
  if (!dot) {
    clearHexSelection();
    return;
  }
  const square = dotSquare(dot.point, dot.records);
  $hexGeometry.set(square.geometry);
  $selectedHex.set(square.point);
  $panel.set('hex');
}

/** A selected hex for the URL: the point, rounded, and the grid level its cell is from (the map's, unless told). */
function hexPoint(lng: number, lat: number, level = $gridLevel.get()): HexPoint {
  return [Number(lng.toFixed(4)), Number(lat.toFixed(4)), level];
}

/** Re-resolve a hex selected via the URL at its level, wherever it is; a link to a cell with no records drops it. */
async function restoreHex() {
  const selected = $selectedHex.get();
  if (!occurrenceLayer || !selected || $hexGeometry.get()) return;
  const [lng, lat, level = $gridLevel.get()] = selected;
  if ($dotsDrawMap.get()) {
    $hexGeometry.set(dotSquare([lng, lat, level]).geometry);
    return;
  }
  const feature = await occurrenceLayer.findCell([lng, lat], level);
  // Another hex was picked meanwhile.
  if ($selectedHex.get() !== selected) return;
  const geometry = feature && geometryOf(feature);
  if (!geometry) {
    clearHexSelection();
    return;
  }
  $hexGeometry.set(geometry);
}

/** The place under a screen point. */
function placeUnder({ x, y }: ScreenPoint): [number, number] {
  const { lng, lat } = map!.unproject([x, y]);
  return [lng, lat];
}

/** Draws GIS mode's layers, areas and lines; while a shape is being drawn the pointer is a pen, not a cell's. */
function startGis(page: MlMap) {
  gis = drawGis(page);
  drawnItems = createDrawnItems(
    page,
    (data) => setData('drawn', data),
    (isDrawing) => {
      clearHover();
      page.getCanvas().style.cursor = isDrawing ? 'crosshair' : '';
    },
  );
  cleanups.push(drawnItems.destroy, gis.stop, () => $hoveredHex.set(null));
}

/** The outline of the hex the tour or a hint points at, kept so its box can follow the map. */
let pointedRing: [number, number][] | null = null;

/** Tour and hints: find the busiest hex in view, select it if asked (panel closed), and publish where it is. */
function findBusiestHex(shouldSelect: boolean) {
  const hex = map && occurrenceLayer ? busiestInView(map, occurrenceLayer.cells()) : undefined;
  const geometry = hex && geometryOf(hex);
  pointedRing = geometry ? geometry.ring : null;
  if (hex && geometry && shouldSelect) {
    const [lng, lat] = hexCentre(hex);
    $hexGeometry.set(geometry);
    $selectedHex.set(hexPoint(lng, lat, hex.properties.level));
  }
  $busiestHexBox.set(pointedBox());
}

/** The pointed-at hex's box on screen, in viewport px. */
const pointedBox = (): ScreenBox | null => (map && pointedRing ? ringBox(map, pointedRing) : null);

/** Keep the tour's or hint's hex box on its hex as the map moves or resizes. */
function followBusiestHex() {
  if ($busiestHexBox.get()) $busiestHexBox.set(pointedBox());
}

const records = (count: number, text: string) => `${text} ${pluralise(count, 'record')}`;

/** The hovered cell's exact count, once the pointer has rested on it (lib/map/cellCounts.ts). */
const hoverCounter = createHoverCounter((wkt, count) => {
  if (count === 0) {
    clearHover();
    occurrenceLayer?.redraw();
  } else if (tooltip.value?.wkt === wkt) tooltip.value = { ...tooltip.value, text: records(count, compact(count)) };
});

/** A cell whose exact count is known to be 0. */
function knownEmpty(hex: Hex): boolean {
  const filter = $mapFilter.get();
  const geometry = geometryOf(hex);
  return !!geometry && knownCount(filter, geometry.wkt) === 0;
}

/** Migration's change for the hovered cell, loading until both months' exact counts arrive. */
const changeCounter = createChangeCounter((wkt) => {
  if (tooltip.value?.wkt === wkt) tooltip.value = { ...tooltip.value, change: migrationChange(wkt) };
});

/** Migration's change for a cell since the month before, its delta null until both months' counts are known. */
function migrationChange(wkt: string): CellChange | null {
  const previous = $mapPrevious.get();
  if (!previous) return null;
  return { delta: knownChange($mapFilter.get(), previous.filter, wkt), since: MONTHS[previous.month - 1]! };
}

/** The hovered Spread cell's live counts, which replace the tile's estimates in its tip. */
const spreadCellCounter = createSpreadCellCounter((cell) => {
  if (tooltip.value?.wkt !== cell.id) return;
  const text = spreadTipText(liveTipProperties(cell)) ?? tooltip.value.text;
  tooltip.value = { ...tooltip.value, text, change: spreadChange(liveChange(cell)) };
});

/** Spread's change since the year before: loading (a null delta) until counted, null when there's no year before. */
function spreadChange(delta: number | null | undefined): CellChange | null {
  if (delta === null) return null;
  return { delta: delta ?? null, since: String($spreadYear.get() - 1) };
}

/** Whether a cell is outlined under the pointer. */
let isHoverOutlined = false;

function clearHover() {
  hoverCounter.cancel();
  spreadCellCounter.cancel();
  changeCounter.cancel();
  tooltip.value = null;
  // Asked on every pointer move off the cells: an outline already gone needs no new draw.
  if (isHoverOutlined) setData('hover', EMPTY);
  isHoverOutlined = false;
  richness?.outlineHover(null);
}

/** Analyse's sheet closed the pinned cell's details (its back button, or sliding away). */
function closeUnpinnedTip(isPinned: boolean) {
  if (!isPinned && tooltip.value?.pinned) clearHover();
}

/** What a pinned tip says when its cell has nothing drawn at the step now on the map. */
const NO_RECORDS_TEXT = 'No records';

/** Brings the pinned tip up to the step now on the map, so moving through the steps keeps it open on its cell. */
function refreshPinnedTip(tip: CellTip) {
  hoverCounter.cancel();
  spreadCellCounter.cancel();
  changeCounter.cancel();
  // No text shows a skeleton in the tip until the new step's count arrives.
  tooltip.value = { ...tip, text: '', change: null };
  if ($spreadMap.get()) void refreshSpreadTip(tip.wkt);
  else map?.once('idle', () => refreshHexTip(tip));
}

/** A pinned Spread tip's count and change for the year now on the map, from the cell's live counts. */
async function refreshSpreadTip(id: string) {
  // A failed count leaves nothing to say for the new year, so the tip closes.
  const cell = await loadLiveSpreadCell(id).catch(() => null);
  if (tooltip.value?.wkt !== id) return;
  if (!cell) {
    clearHover();
    return;
  }
  const text = spreadTipText(liveTipProperties(cell)) ?? NO_RECORDS_TEXT;
  tooltip.value = { ...tooltip.value, text, change: spreadChange(liveChange(cell)) };
}

/** A pinned Migration tip's count and change for the month now drawn, read from the hex under its point. */
function refreshHexTip(tip: CellTip) {
  const pinned = tip.pinned;
  if (!pinned || tooltip.value?.wkt !== tip.wkt || !tooltip.value.pinned) return;
  const point = { x: tip.x, y: tip.y };
  const feature = hexAt(point);
  const geometry = feature && geometryOf(feature);
  if (!geometry || geometry.wkt !== tip.wkt) {
    tooltip.value = { ...tooltip.value, text: NO_RECORDS_TEXT, change: null };
    return;
  }
  showHexTip(point, feature, geometry);
  tooltip.value = { ...tooltip.value, pinned };
}

/** The map's filter moved only to another month: Migration stepped, with the species and filters as they were. */
function isMonthStep(filter: OccurrenceFilter, previous: OccurrenceFilter | undefined): boolean {
  return (
    Boolean(previous) && JSON.stringify({ ...filter, months: null }) === JSON.stringify({ ...previous, months: null })
  );
}

/** A change of map filter closes the tip, unless it only steps Migration's month under a pinned tip. */
function onMapFilter(filter: OccurrenceFilter, previous: OccurrenceFilter | undefined) {
  if (tooltip.value?.pinned && !$spreadMap.get() && isMonthStep(filter, previous)) refreshPinnedTip(tooltip.value);
  else clearHover();
}

function onMove(event: { point: ScreenPoint }) {
  // The map on its own: no tips.
  if ($isMapOnly.get()) return;
  if ($mode.get() === 'gis') {
    moveInGis(event.point);
    return;
  }
  // Pin mode: no cell hover, the cursor says a click drops the pin.
  // Dragging: the tooltip stays hidden until the drag ends (dragstart clears it).
  // Pinned: the tip stays on its cell until a click elsewhere.
  if ($mapMode.get() === 'pin' || map!.dragPan.isActive() || tooltip.value?.pinned) return;
  if ($richnessDrawsMap.get()) {
    showRichnessTip(event.point);
    return;
  }
  if ($spreadMap.get()) {
    showSpreadTip(event.point);
    return;
  }
  if ($dotsDrawMap.get()) {
    showDotTip(event.point);
    return;
  }
  const feature = hexAt(event.point);
  const geometry = feature && geometryOf(feature);
  // A cell counted at 0 stays drawn until the map's next draw drops it; until then it is no cell to tip.
  if (!geometry || knownCount($mapFilter.get(), geometry.wkt) === 0) {
    clearHover();
    map!.getCanvas().style.cursor = '';
    return;
  }
  outlineHover(geometry.wkt, feature.geometry);
  showHexTip(event.point, feature, geometry);
  map!.getCanvas().style.cursor = 'pointer';
}

/** GIS mode: a shape being drawn follows the pointer; else the hexagon under it is outlined. */
function moveInGis(point: ScreenPoint) {
  if (offGlobe(point) || drawnItems!.move(placeUnder(point)) || map!.dragPan.isActive()) $hoveredHex.set(null);
  else setHoveredHex(gis!.hexAt(placeUnder(point)) ?? null);
}

/** Sets the hexagon under the pointer, unless it is the one already there. */
function setHoveredHex(hex: GridHex | null) {
  const hovered = $hoveredHex.get();
  if (hovered?.place !== hex?.place || hovered?.level !== hex?.level) $hoveredHex.set(hex);
}

/** GIS mode: a click goes to what is drawn first, then a dot that is one place, else picks the hexagon under it. */
function pickInGis(point: ScreenPoint, place: [number, number], isAdding: boolean) {
  if (drawnItems!.pick(point, place)) return;
  $gisSheet.set('details');
  // Close in, each dot is one place; further out a dot has less to say than the hexagon under it.
  const dot = isAdding ? null : dots?.dotAt(point);
  if (dot?.isPlace) {
    pickPlace(dot.point);
    return;
  }
  const hex = gis!.hexAt(place);
  if (hex) pickHex(hex, isAdding);
}

/** Outlines the hovered cell, keyed by `key` so moving within the same cell skips resending it to the map worker. */
function outlineHover(key: string, geometry: GeoJSON.Geometry) {
  if (tooltip.value?.wkt === key) return;
  isHoverOutlined = true;
  setData('hover', { type: 'FeatureCollection', features: [{ type: 'Feature', properties: {}, geometry }] });
}

/** A hex's tip: its share of the group's records on Migration's share map, else its records; in Migration, its change. */
function showHexTip(point: ScreenPoint, feature: Hex, geometry: HexGeometry) {
  const filter = $mapFilter.get();
  const previous = $mapPrevious.get();
  if (previous) changeCounter.hover(filter, previous.filter, geometry.wkt);
  const tip = { x: point.x, y: point.y, wkt: geometry.wkt, change: migrationChange(geometry.wkt) };
  const share = feature.properties.share;
  const group = $analyseGroup.get();
  if (share !== undefined && group) {
    tooltip.value = { ...tip, text: `${formatShare(share)} of ${group.name} records` };
    return;
  }
  // The tile's count is an estimate (~) until the exact one is known.
  const exact = knownCount(filter, geometry.wkt);
  const text =
    exact === undefined
      ? records(geometry.tileTotal, `~${compact(geometry.tileTotal)}`)
      : records(exact, compact(exact));
  tooltip.value = { ...tip, text };
  hoverCounter.hover(filter, geometry.wkt);
}

/** Spread's tip: the records in the cell under the pointer on the heat map, else the year it was first recorded. */
function showSpreadTip(point: ScreenPoint) {
  const cell = map!.queryRenderedFeatures([point.x, point.y], { layers: [SPREAD_LAYER] })[0];
  // The tile's values are estimates (~) until the cell's live counts arrive.
  const text = cell && spreadTipText(cell.properties, '~');
  if (!cell || !text) {
    clearHover();
    map!.getCanvas().style.cursor = '';
    return;
  }
  const id = String(cell.properties['id']);
  map!.getCanvas().style.cursor = 'pointer';
  if (tooltip.value?.wkt === id) {
    tooltip.value = { ...tooltip.value, x: point.x, y: point.y };
    return;
  }
  outlineHover(id, cell.geometry);
  tooltip.value = { x: point.x, y: point.y, text, wkt: id, change: spreadChange(undefined) };
  spreadCellCounter.hover(id);
}

/** Richness's hexagon under a screen point, if any. */
function richnessAt(point: ScreenPoint) {
  if (!map || offGlobe(point)) return undefined;
  const { lng, lat } = map.unproject([point.x, point.y]);
  return richness?.hexAt(lng, lat);
}

/** Richness's tip: the species found in the hexagon under the pointer, and how well recorded it is. */
function showRichnessTip(point: ScreenPoint) {
  const hex = richnessAt(point);
  map!.getCanvas().style.cursor = hex ? 'pointer' : '';
  if (!hex) {
    clearHover();
    return;
  }
  richness!.outlineHover(hex);
  const text = speciesCountText(hex.found);
  tooltip.value = { x: point.x, y: point.y, wkt: String(hex.place), text, detail: RECORDING_LABELS[hex.step] };
}

/** The dots' tip: the records at the place under the pointer, or in a dot that several places share. */
function showDotTip(point: ScreenPoint) {
  const dot = dots?.dotAt(point);
  map!.getCanvas().style.cursor = '';
  if (!dot) {
    clearHover();
    return;
  }
  const text = records(dot.records, dot.records.toLocaleString('en-GB'));
  const detail = dot.isPlace ? 'At this exact place' : 'Zoom in to split this dot into places';
  tooltip.value = { x: point.x, y: point.y, wkt: '', text, detail };
}

/** Picks Richness's hexagon at a point for the panel, or drops the picked one. */
function pickRichness(point: ScreenPoint, { lng, lat }: LngLatPoint) {
  const hex = richnessAt(point);
  pickRichnessHex(hex ? [lng, lat, hex.level] : null);
  if (!hex) return;
  $analysePanelOpen.set(true);
  if (!hasSheetLayout()) return;
  // As in Explore: the tap's own tip would sit over the sheet, whose height is only known after the render.
  clearHover();
  void nextTick(() => centreAboveSheet(lng, lat));
}

/**
 * What a spread cell's tip says, from its properties; null for a cell without them.
 * @param approximate Put before the number while it's an estimate.
 */
function spreadTipText(properties: Record<string, unknown>, approximate = ''): string | null {
  const total = Number(properties['total']);
  if (Number.isFinite(total)) return records(total, `${approximate}${compact(total)}`);
  const share = Number(properties['share']);
  const group = $analyseGroup.get();
  if (Number.isFinite(share)) return `${approximate}${formatShare(share)} of ${group?.name ?? 'its group’s'} records`;
  const speciesShare = Number(properties['speciesShare']);
  if (Number.isFinite(speciesShare)) return `${approximate}${formatFineShare(speciesShare)} of its records`;
  const rate = Number(properties['rate']);
  if (Number.isFinite(rate)) return `${approximate}${formatRate(rate)} per million records`;
  return firstYearText(properties['firstYear'], approximate);
}

/** A first-records cell's tip: the year it reached the minimum of records, or (null) that it hasn't. */
function firstYearText(firstYear: unknown, approximate: string): string | null {
  if (firstYear === null) return `Fewer than ${$analyseMinRecords.get()} records`;
  if (firstYear === undefined) return null;
  const [firstIncluded] = yearsIncluded($analyseYears.get());
  const year = Number(firstYear);
  return year < firstIncluded ? `Recorded before ${firstIncluded}` : `First recorded in ${approximate}${year}`;
}

/** Whether the map was last worked by pointer: Enter then ends a shape being drawn, rather than adding a corner under the crosshair. */
let isPointing = false;

function onClick(event: MapMouseEvent) {
  isPointing = true;
  if (!map || offGlobe(event.point)) return;
  pickAt(event.point, event.lngLat.wrap(), event.originalEvent.shiftKey);
}

/**
 * A click or Enter on the map: drops Near me's pin, or acts on the cell there as the mode does.
 * @param isAdding Shift is held, which adds to what GIS mode has picked.
 */
function pickAt(point: ScreenPoint, lngLat: LngLatPoint, isAdding = false) {
  // What a pick opens is out of sight.
  if ($isMapOnly.get()) return;
  if ($mapMode.get() === 'pin') {
    setNearLocation(lngLat.lat, lngLat.lng);
    return;
  }
  if ($mode.get() === 'gis') {
    pickInGis(point, [lngLat.lng, lngLat.lat], isAdding);
    return;
  }
  if ($richnessDrawsMap.get()) {
    pickRichness(point, lngLat);
    return;
  }
  // Time series has no cell panel: with a species, a click (a tap on phones) pins the cell's details; without, the tip.
  if ($analyseFilter.get()) {
    pinTip(point, lngLat);
    return;
  }
  if ($mode.get() === 'analyse') {
    onMove({ point });
    return;
  }
  // A tap fires a hover tip first, which would sit over the sheet the selection opens.
  const isSheet = hasSheetLayout();
  if (isSheet) clearHover();
  selectAt(point, lngLat);
  // The hex sheet opens with the selection, so its height is only known after the render.
  if (isSheet && $selectedHex.get()) void nextTick(() => centreAboveSheet(lngLat.lng, lngLat.lat));
}

/**
 * Pins the picked cell's tip, with its details and a way into Explore. With a tip by its cell, a click only closes
 * it; with the details in the phone sheet, a tap on another cell moves them there (and one off the cells closes them).
 */
function pinTip(point: ScreenPoint, lngLat: LngLatPoint) {
  const isClosingOnly = Boolean(tooltip.value?.pinned) && !isTipInSheet.value;
  clearHover();
  if (isClosingOnly) return;
  onMove({ point });
  const target = tooltip.value && exploreTarget(tooltip.value, point, lngLat);
  if (!tooltip.value || !target) return;
  isTipInSheet.value = hasSheetLayout();
  tooltip.value = { ...tooltip.value, pinned: target };
  // The sheet opens with the pin, so its height is only known after the render.
  const [lng, lat] = target.point ?? [];
  if (isTipInSheet.value && lng !== undefined && lat !== undefined) void nextTick(() => centreAboveSheet(lng, lat));
}

/** Centres a tapped cell in the band of map left above the phone sheet. */
function centreAboveSheet(lng: number, lat: number) {
  if (map) easeToPoint(map, lng, lat);
}

/**
 * A tip by its cell stays where it was put, so it goes as the map moves from under it. Details in the sheet stay:
 * they are about the cell, which keeps its outline, and on the globe even a pan can change the zoom.
 */
function clearUnlessInSheet() {
  if (!(tooltip.value?.pinned && isTipInSheet.value)) clearHover();
}

/** Keeps a sheet tip's point on its cell as the map moves, as a Migration step reads the hex there (refreshHexTip). */
function followSheetTip() {
  const [lng, lat] = tooltip.value?.pinned?.point ?? [];
  if (!map || !tooltip.value || !isTipInSheet.value || lng === undefined || lat === undefined) return;
  const { x, y } = pointOf(map, [lng, lat]);
  tooltip.value = { ...tooltip.value, x, y };
}

/** The tip's cell as Explore selects it: Spread's cell by its id (one of Explore's at its level), else the hex at the point. */
function exploreTarget(tip: CellTip, point: ScreenPoint, lngLat: LngLatPoint): ExploreTarget | null {
  const isSpread = Boolean($spreadMap.get());
  const hex = isSpread ? $spreadCells.get()?.hexes.get(tip.wkt) : hexAt(point);
  const geometry = hex && geometryOf(hex);
  if (!geometry) return null;
  const level = isSpread ? $spreadLevel.get() : hex.properties.level;
  return { geometry, point: hexPoint(lngLat.lng, lngLat.lat, level) };
}

/** The pinned tip's button: the cell's records in Explore, at the zoom that draws the cell's grid. */
function viewInExplore() {
  const target = tooltip.value?.pinned;
  clearHover();
  if (!target) return;
  exploreAnalyseCell(target.geometry, target.point);
  const [lng, lat, level] = target.point ?? [];
  if (lng !== undefined && lat !== undefined && level !== undefined) showGridLevel(level, lng, lat);
}

/** How far inside a grid level's zooms a flight to it lands, so a slightly short flight still draws that level. */
const LEVEL_EDGE_ZOOM = 0.25;

/** Flies to a point at the nearest zoom where the grid is at `level`; nothing when it already is. */
function showGridLevel(level: number, lng: number, lat: number) {
  if (!map || !occurrenceLayer) return;
  const layer = occurrenceLayer;
  const levelAt = (zoom: number) => layer.levelAt(zoom, lat);
  const zoom = map.getZoom();
  if (levelAt(zoom) === level) return;
  const maxZoom = map.getMaxZoom();
  const start = zoomPastLevel(levelAt, level - 1, maxZoom);
  const end = zoomPastLevel(levelAt, level, maxZoom);
  // The finest level has no zoom past it.
  const middle = Number.isFinite(end) ? (start + end) / 2 : start + LEVEL_EDGE_ZOOM;
  const target = zoom < start ? Math.min(start + LEVEL_EDGE_ZOOM, middle) : Math.max(end - LEVEL_EDGE_ZOOM, middle);
  flyMap(map, { kind: 'point', lng, lat, zoom: target });
}

/** The pointer left the map: drop the hover, unless the tip is pinned (the pointer may be on its way to it). */
function onMouseOut() {
  $hoveredHex.set(null);
  if (!tooltip.value?.pinned) clearHover();
}

function onKey(event: KeyboardEvent) {
  if (!map) return;
  if (event.key.startsWith('Arrow')) isPointing = false;
  if (pressViewKey(event) || ($mode.get() === 'gis' && drawnItems?.key(event.key))) {
    event.preventDefault();
  } else if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault();
    const canvas = map.getCanvas();
    if ($draft.get() && isPointing) {
      finishDraft();
      return;
    }
    const point = { x: canvas.clientWidth / 2, y: canvas.clientHeight / 2 };
    pickAt(point, map.unproject([point.x, point.y]).wrap());
  } else if (event.key === 'Escape') {
    clearHover();
    clearHexSelection();
    pickRichnessHex(null);
    clearSelection();
  }
}

/** Builds the style again when the HDR mode asks for another, but not for the rest of its look. */
function listenToStyleChoice(): () => void {
  let known = currentStyleChoice();
  return $hdrStyle.listen(() => {
    const choice = currentStyleChoice();
    if (choice !== known) void rebuildStyle();
    known = choice;
  });
}

let styleSeq = 0;
async function rebuildStyle() {
  if (!map) return;
  const mine = ++styleSeq;
  const style = await styleFor();
  if (map && mine === styleSeq) map.setStyle(style, { diff: false });
}

type MapLibre = typeof import('maplibre-gl');

/** MapLibre's own tile and label cross-fade. */
const MAP_FADE_MS = 200;

/** Canvas pixels per CSS pixel while a lightbox hides the map. */
const PAUSED_PIXEL_RATIO = 1;

/** Loads MapLibre and points it at the bundled worker. */
async function loadMapLibre(): Promise<MapLibre> {
  const maplibre = await import('maplibre-gl');
  maplibre.setWorkerUrl(mapWorkerUrl);
  maplibre.addProtocol(HEX_PROTOCOL, answerHexTile);
  maplibre.addProtocol(DOT_PROTOCOL, answerDotTile);
  return maplibre;
}

/** How the occurrence layer reads the filter and reports cells, level, progress and failure. */
function occLayerOptions(): OccLayerOptions {
  return {
    filter: () => $mapFilter.get(),
    baseline: () => $mapBaseline.get(),
    // Flat, a zoom is one size on screen everywhere, as it is at the globe's equator.
    latitude: () => (isMapFlat() ? 0 : undefined),
    upcoming: () => $mapUpcoming.get(),
    listenFilter: (onChange) => {
      // Playing starts loading Migration's next months ahead.
      const stops = [
        $mapFilter.listen(onChange),
        $mapBaseline.listen(onChange),
        $analysePlaying.listen(onChange),
        $spreadDrawsMap.listen(onChange),
        $bakedMapsDrawn.listen(onChange),
        $dotsDrawMap.listen(onChange),
      ];
      return () => stops.forEach((stop) => stop());
    },
    isIdle: () => $spreadDrawsMap.get() || $bakedMapsDrawn.get() || $dotsDrawMap.get(),
    emptyCheck: () => (hasKnownEmpty($mapFilter.get()) ? knownEmpty : null),
    onCells: (totals, level) => fitColours(totals, level, null),
    onMoreCells: (totals, level) => fitColours(totals, level, $densityPeak.get()),
    onLevel: (level) => {
      $gridLevel.set(level);
      // The map may publish its bounds before the layer has its new level. Passing through a level mid-zoom, it waits
      // for the end: what follows the bounds asks GBIF for the place in view.
      if (!map?.isMoving()) publishBounds();
    },
    onProgress: setTileProgress,
    onFailed: noteTileFailure,
  };
}

/** Publish the visible extent, and the tiles Spread's cells load for, at its level for the map's. */
function publishBounds() {
  if (map) $mapBounds.set(viewBounds(map));
  if (!occurrenceLayer) return;
  const level = spreadLevel($gridLevel.get());
  $spreadViewTiles.set({ level, tiles: occurrenceLayer.viewTiles(level) });
}

/** Once the map has settled and every hex tile is in: whether any cell is drawn in view, Spread's or Richness's in its place. GIS's panels say how its layers are getting on. */
function publishEmpty() {
  if ($richnessDrawsMap.get()) {
    const { status } = $richnessMap.get();
    $viewCheck.set({ isEmpty: status === 'empty' || status === 'failed' });
    return;
  }
  // The dots' legend says itself when they are out of view, and GIS mode has no legend.
  if ($dotsDrawMap.get() || $mode.get() === 'gis') {
    $viewCheck.set({ isEmpty: false });
    return;
  }
  if (!map || $mapLoad.get().loading) return;
  const layer = $spreadMap.get() ? SPREAD_LAYER : shownHexSlot(map)?.layer;
  const hasLayer = Boolean(layer && map.getLayer(layer));
  $viewCheck.set({ isEmpty: !$tilesFailed.get() && hasLayer && !hasCellInView(map, layer!) });
}

/** After a move: publish the new extent and view, unless the view is already the stored one. */
function onMoveEnd() {
  if (!map) return;
  publishBounds();
  const center = map.getCenter().wrap();
  const next = { lng: center.lng, lat: center.lat, zoom: map.getZoom() };
  if (!sameView(next, $mapView.get())) $mapView.set(next);
}

const MAP_ARIA_LABEL =
  'Map of occurrence records. Use arrow keys to pan, plus and minus to zoom, Enter to select the cell under the crosshair, Escape to clear, H to hide the controls, F for full screen.';

/** Publishes the map for the share card once its style is in, as there is nothing to copy before that. */
function publishShareSource(MapClass: MapLibre['Map'], page: MlMap) {
  page.once('style.load', () => $shareSource.set({ MapClass, page }));
  cleanups.push(() => $shareSource.set(null));
}

/** Controls, accessibility label, dev hook and size tracking for a freshly created map. */
function decorateMap(maplibre: MapLibre, element: HTMLElement) {
  if (!map) return;
  // Each control goes on top of the last: the shape, then locate, above the zoom buttons (phones show none of them),
  // info below them.
  map.addControl(new maplibre.NavigationControl({ showCompass: false }), 'bottom-right');
  map.addControl(
    createLocateControl(flyToLocation, (failure) => $locateFailure.set(failure)),
    'bottom-right',
  );
  const shapeControl = createShapeControl($mapShape.get(), setMapShape);
  map.addControl(shapeControl, 'bottom-right');
  cleanups.push($mapShape.listen(shapeControl.show));
  publishShareSource(maplibre.Map, map);
  startGis(map);
  drawnOver.value = map;
  if (import.meta.env.DEV) (window as unknown as { __map?: MlMap }).__map = map;
  map.touchZoomRotate.disableRotation();
  map.getCanvas().setAttribute('aria-label', MAP_ARIA_LABEL);
  // Track container size (window resize alone misses layout changes).
  const resizeObserver = new ResizeObserver(() => map?.resize());
  resizeObserver.observe(element);
  cleanups.push(() => resizeObserver.disconnect());
}

/** Wires the map's own events: extent, view, hover, click, style loads and keyboard. */
function listenToMap() {
  if (!map) return;
  map.once('load', publishBounds);
  if (container.value) cleanups.push(tameAttribution(map, container.value, hasSheetLayout()));
  map.on('moveend', onMoveEnd);
  map.on('idle', publishEmpty);
  map.on('move', followBusiestHex);
  map.on('resize', followBusiestHex);
  map.on('resize', trimAtmosphere);
  map.on('mousemove', onMove);
  map.on('mouseout', onMouseOut);
  map.on('dragstart', clearUnlessInSheet);
  map.on('zoomstart', clearUnlessInSheet);
  map.on('moveend', followSheetTip);
  // A new month or filter changes every cell's count, so a tip still up would be stale.
  cleanups.push(
    $mapFilter.listen(onMapFilter),
    $spreadHeat.listen(showSpreadRedraw),
    $analyseCellPinned.listen(closeUnpinnedTip),
  );
  map.on('click', onClick);
  map.on('style.load', syncOverlays);
  startRichness(map);
  startDots(map);
  map.getCanvas().addEventListener('keydown', onKey);
  cleanups.push(() => map?.getCanvas().removeEventListener('keydown', onKey));
}

/** The hex tiles for the view are all in: repaint. */
function onLoadChange(load: { loading: boolean }) {
  // A load that drew nothing new renders nothing, so no idle follows: ask for one.
  if (!load.loading) map?.triggerRepaint();
}

/** A new density ramp or opacity, comparing with a baseline or not, Migration's minimum or Spread's level only repaints. */
const HEX_PAINT_STORES = [
  $ramp,
  $hexOpacity,
  $mapBaseline,
  $migrationRecordScale,
  $densityPeak,
  $migrationMinRecords,
  $spreadLevel,
];

/** Draws the richness maps while Analyse's Richness tab is open, in place of the records' hexes. */
function startRichness(page: MlMap) {
  richness = drawRichness(page);
  cleanups.push(
    () => richness?.stop(),
    $bakedMapsDrawn.listen(() => drawSpread()),
    $richnessMap.listen(publishEmpty),
  );
}

/** Draws the dots trial while it is on, in place of the records' hexes. */
function startDots(page: MlMap) {
  dots = drawDots(page);
  cleanups.push(
    () => dots?.stop(),
    drawHdr(page),
    $dotsDrawMap.listen(() => {
      clearHover();
      clearHexSelection();
      drawSpread();
    }),
  );
}

/** The switch or button that changed it is gone from the page, so the map takes the focus, and its keys work. */
function onMapOnly() {
  clearHover();
  map?.getCanvas().focus({ preventScroll: true });
}

/** Redraws the map as a globe or flat. A style still loading takes the shape as it comes in (`syncOverlays`). */
function switchShape(shape: MapShape) {
  if (!map?.getLayer(SPREAD_LAYER)) return;
  clearUnlessInSheet();
  applyMapShape(map, shape);
}

/** Goes to a view set elsewhere (the back button, say), unless the map is there already. */
function goToView(view: MapView) {
  if (!map) return;
  const center = map.getCenter().wrap();
  if (!sameView(view, { lng: center.lng, lat: center.lat, zoom: map.getZoom() }))
    map.jumpTo({ center: [view.lng, view.lat], zoom: view.zoom });
}

/** Store → map: view, basemap, ramp, selection, mode, "near me" and fly requests. */
function listenToStores() {
  // A flight planned before the first style loads is measured on the flat map and breaks when the globe switches on.
  const globeReady = new Promise<void>((resolve) => map?.once('style.load', () => resolve()));
  cleanups.push(
    $basemap.listen(() => void rebuildStyle()),
    listenToStyleChoice(),
    $hdrDraws.listen(trimAtmosphere),
    $mapShape.listen(switchShape),
    $isMapOnly.listen(onMapOnly),
    followFullscreen(),
    $mapLoad.listen(onLoadChange),
    ...HEX_PAINT_STORES.map((store) => store.listen(() => paintHexes())),
    $spreadMap.listen((collection) => drawSpread(collection)),
    $mapView.listen(goToView),
    ...[$hexGeometry, $recordPlace, $ratedRing, $bakedMapsDrawn].map((store) =>
      store.listen(() => setData('selected', selectedData())),
    ),
    $selectedHex.listen((selected) => {
      if (!selected) $hexGeometry.set(null);
      else void restoreHex();
    }),
    $mapMode.subscribe((mode) => {
      if (!map) return;
      clearHover();
      map.getCanvas().style.cursor = mode === 'pin' ? PIN_CURSOR : '';
    }),
    ...[$nearAt, $nearRadius, $mapMode].map((store) => store.listen(() => setData('near', nearData()))),
    $flyTo.subscribe((request) => {
      if (!request) return;
      $flyTo.set(null);
      void globeReady.then(() => map && flyMap(map, request));
    }),
    $reading.listen(() => map?.setPixelRatio(mapPixelRatio())),
    // Hidden behind a lightbox, the smallest drawing buffer frees the most memory for the photo's pinch-zoom.
    $lightboxOpen.listen((isOpen) => map?.setPixelRatio(isOpen ? PAUSED_PIXEL_RATIO : mapPixelRatio())),
    $busiestHexRequest.subscribe((request) => {
      if (!request) return;
      $busiestHexRequest.set(null);
      findBusiestHex(request === 'select');
    }),
  );
}

/** Go to an expanded record, or zoom out to its large area, and back again (lib/map/recordFit.ts); size its area. */
function followRecord() {
  const recordMap = map;
  if (!recordMap) return;
  const fit = createRecordFit({
    map: recordMap,
    coveredEdges: () => coveredEdges(recordMap),
    // To the box's own middle: fitting a padded box on a small globe can leave a lone point on the globe's rim.
    fitBox: (bbox, maxZoom) => {
      const [west, south, east, north] = bbox;
      const centre = [(west + east) / 2, (south + north) / 2] as const;
      flyToBounds(recordMap, { kind: 'bounds', bbox, maxZoom, centre });
    },
  });
  // As with $flyTo, a flight planned before the first style loads breaks, so a record open from the URL waits for it.
  let isStyleLoaded = false;
  recordMap.once('style.load', () => {
    isStyleLoaded = true;
    fit($recordPlace.get());
  });
  // The zoom where the grid turns finer moves with the centre's latitude and the filters.
  recordMap.on('moveend', sizeRecordPlace);
  cleanups.push(
    // Sized first, so the fit sees where the new area shows from.
    $recordPlace.listen(sizeRecordPlace),
    $recordPlace.listen((place) => isStyleLoaded && fit(place)),
    $hexGeometry.listen(sizeRecordPlace),
    $gridLevel.listen(sizeRecordPlace),
    () => recordMap.off('moveend', sizeRecordPlace),
  );
}

/** Size the expanded record's area for the selected cell (lib/map/recordZoom.ts). */
function sizeRecordPlace() {
  if (!map) return;
  sizeRecordLayers(map, $hexGeometry.get() ? gridFinerZoom() : Infinity, zoomShowingArea($recordPlace.get()?.area));
}

/** The zoom where the grid at the map's latitude turns finer than the selected cell; Infinity if never or unknown. */
function gridFinerZoom(): number {
  const selectedLevel = $selectedHex.get()?.[2];
  if (!map || !occurrenceLayer || selectedLevel === undefined || $dotsDrawMap.get()) return Infinity;
  const layer = occurrenceLayer;
  const centreLat = map.getCenter().lat;
  return zoomPastLevel((zoom) => layer.levelAt(zoom, centreLat), selectedLevel, map.getMaxZoom());
}

/** Page-level events: theme switches and client-side page swaps. */
function listenToPage() {
  // Theme switch: the plain basemap and accent colours follow it.
  const observer = new MutationObserver(() => void rebuildStyle());
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  cleanups.push(() => observer.disconnect());

  // The map is persisted across ClientRouter swaps; size may have changed.
  const onSwap = () => requestAnimationFrame(() => map?.resize());
  document.addEventListener('astro:after-swap', onSwap);
  cleanups.push(() => document.removeEventListener('astro:after-swap', onSwap));
}

/**
 * Resolves once the page shows the map: at once on the map, or on the swap to it.
 * A visit that starts on /tree (map hidden) then never pays for MapLibre, the basemap or hex tiles.
 */
function mapShown(element: HTMLElement): Promise<void> {
  const isShown = () => element.closest('.app-shell')?.getAttribute('data-map') !== 'hidden';
  if (isShown()) return Promise.resolve();
  return new Promise((resolve) => {
    const onSwap = () => {
      if (!isShown()) return;
      document.removeEventListener('astro:after-swap', onSwap);
      resolve();
    };
    document.addEventListener('astro:after-swap', onSwap);
    cleanups.push(() => document.removeEventListener('astro:after-swap', onSwap));
  });
}

onMounted(async () => {
  if (!container.value) return;
  await mapShown(container.value);
  if (!hasWebgl2()) {
    $mapUnsupported.set(true);
    $mapLoad.set({ loading: false, done: 0, total: 0 });
    return;
  }
  warmHexDecoder();
  const styleChoice = currentStyleChoice();
  // The basemap's style is another download, so it starts beside MapLibre's rather than after it.
  const [maplibre, style] = await Promise.all([loadMapLibre(), styleFor()]);
  const view = $mapView.get();
  const element = container.value;
  if (!element) return;
  map = new maplibre.Map({
    container: element,
    style,
    center: [view.lng, view.lat],
    zoom: view.zoom,
    minZoom: MIN_ZOOM,
    ...HEX_MAP_OPTIONS,
    attributionControl: { compact: true },
    maxPitch: 0,
    dragRotate: false,
    renderWorldCopies: isMapFlat(),
    fadeDuration: prefersReducedMotion() ? 0 : MAP_FADE_MS,
    pixelRatio: mapPixelRatio(),
  });
  keepGlobeTilesOnWrapJumps(map);
  occurrenceLayer = createOccLayer(map, occLayerOptions());
  void restoreHex();
  cleanups.push(() => occurrenceLayer?.destroy());
  decorateMap(maplibre, element);
  listenToMap();
  listenToStores();
  flyToLinkedTaxa();
  followRecord();
  listenToPage();
  // A basemap or theme picked while the first style loaded came before the listeners above.
  if (currentStyleChoice() !== styleChoice) void rebuildStyle();
});

onBeforeUnmount(() => {
  hoverCounter.cancel();
  changeCounter.cancel();
  cleanups.forEach((cleanup) => cleanup());
  drawnOver.value = undefined;
  map?.remove();
  map = undefined;
});
</script>

<template>
  <div class="map-canvas relative size-full" :class="{ 'map-only': isMapOnly }" data-testid="map">
    <div
      ref="container"
      class="size-full"
      :class="{ invisible: isLightboxOpen }"
      role="region"
      aria-label="Occurrence map"
    ></div>
    <div class="crosshair" aria-hidden="true"></div>
    <!-- AnalysePanel renders the sheet's place for it in the same update as the pin, hence defer. -->
    <Teleport v-if="tooltip?.pinned" defer to=".analyse-cell-sheet" :disabled="!isTipInSheet">
      <div
        :class="pinnedTipClass"
        :style="isTipInSheet ? undefined : { left: `${pinnedLeft}px`, top: `${tooltip.y}px` }"
        @keydown.esc="clearHover"
      >
        <AnalyseCellTip
          :key="tooltip.wkt"
          :wkt="tooltip.pinned.geometry.wkt"
          :cell-id="tooltip.wkt"
          :text="tooltip.text"
          :change="tooltip.change ?? null"
          :is-in-sheet="isTipInSheet"
          @explore="viewInExplore"
          @close="clearHover"
        />
      </div>
    </Teleport>
    <div
      v-else-if="tooltip"
      class="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-[calc(100%+0.5rem)] rounded-md bg-surface px-2.5 py-2 text-xs leading-none text-text shadow-panel"
      :style="{ left: `${tooltip.x}px`, top: `${tooltip.y}px` }"
    >
      <p class="flex h-[1.5em] items-center gap-2 whitespace-nowrap">
        <span class="font-medium tabular-nums">{{ tooltip.text }}</span>
        <RecordChange v-if="tooltip.change" v-bind="tooltip.change" />
      </p>
      <p v-if="tooltip.detail" class="mt-1.5 text-subtle">{{ tooltip.detail }}</p>
      <p v-if="analyseFilter" class="mt-1.5 flex items-center gap-1 text-subtle">
        <UiIcon name="mouse" aria-hidden="true" />
        More info
      </p>
    </div>
    <ShowControlsButton v-if="isMapOnly" />
    <GisMarks v-if="drawnOver && mode === 'gis'" :map="drawnOver" />
    <WebglNotice v-if="unsupported" />
  </div>
</template>

<style scoped>
/* Crosshair appears only while the map has keyboard focus. */
.crosshair {
  position: absolute;
  left: 50%;
  top: 50%;
  width: 22px;
  height: 22px;
  margin: -11px 0 0 -11px;
  border: 2px solid var(--accent);
  border-radius: 50%;
  pointer-events: none;
  opacity: 0;
  transition: opacity var(--dur-fast) var(--ease);
}

.map-canvas:has(canvas:focus-visible) .crosshair {
  opacity: 1;
}
</style>

<style>
/* MapLibre's own DOM (controls, attribution), so unscoped. */
/* Zoom and info match the app's floating buttons: 40px squares, --radius corners, the house stroke icons drawn in
   the theme's text colours through a mask, 0.75rem in from the edge and 0.5rem apart. */
.map-canvas {
  --control-size: 2.5rem;
}
.map-canvas .maplibregl-ctrl-bottom-right {
  right: calc(var(--edge-right) - 0.75rem); /* the controls carry the 0.75rem as their own margin */
  bottom: 0.25rem;
}
/* Phones: 44px for thumbs, the size of the Filters button below them. */
@media (max-width: 767.98px) {
  .map-canvas {
    --control-size: 2.75rem;
  }
}

/* Desktop: the buttons sit left of an open side panel and slide with it, as the mode and basemap switches do
   (ExplorerOverlay), so zoom, locate and info stay in reach. */
@media (min-width: 768px) {
  .map-canvas .maplibregl-ctrl-bottom-right {
    transition: transform var(--dur-slow) var(--ease);
  }
  .app-shell:has(.side-panel:not(.collapsed, .slide-leave-active)) .map-canvas .maplibregl-ctrl-bottom-right {
    transform: translateX(calc(-1 * (var(--panel-width) + 0.75rem)));
  }
  /* Open credits wrap before the legend dock and its tab (18rem wide, plus the gaps). The floor keeps
     them readable in a window too narrow for dock, credits and panel side by side. */
  .map-canvas .maplibregl-ctrl-attrib.maplibregl-compact-show {
    max-width: max(12rem, 100vw - 18.5rem - var(--edge-left) - var(--edge-right));
  }
  .app-shell:has(.side-panel:not(.collapsed, .slide-leave-active))
    .map-canvas
    .maplibregl-ctrl-attrib.maplibregl-compact-show {
    max-width: max(12rem, 100vw - 19.25rem - var(--edge-left) - var(--edge-right) - var(--panel-width));
  }
  /* In a short window the column of controls reaches the panel's edge tab, so it stands clear of it. */
  @media (max-height: 700px) {
    .app-shell:has(.side-panel.collapsed) .map-canvas .maplibregl-ctrl-bottom-right {
      transform: translateX(-1.5rem);
    }
    .app-shell:has(.side-panel.collapsed) .map-canvas .maplibregl-ctrl-attrib.maplibregl-compact-show {
      max-width: max(12rem, 100vw - 20rem - var(--edge-left) - var(--edge-right));
    }
    .app-shell:has(.side-panel:not(.collapsed, .slide-leave-active)) .map-canvas .maplibregl-ctrl-bottom-right {
      transform: translateX(calc(-1 * (var(--panel-width) + 2.25rem)));
    }
  }
  /* Analyse's floating player holds the bottom centre, so open credits sit above it (its height plus gaps). */
  .app-shell:has(.player-region.floating) .map-canvas .maplibregl-ctrl-attrib.maplibregl-compact-show {
    margin-bottom: 5.25rem;
  }
  /* GIS mode's scale is at the bottom too, and too near them on a laptop's screen. */
  .app-shell:has(.gis-scale) .map-canvas .maplibregl-ctrl-attrib.maplibregl-compact-show {
    margin-bottom: 3.25rem;
  }
}
.map-canvas .maplibregl-ctrl-bottom-right .maplibregl-ctrl {
  margin: 0 0.75rem 0.5rem 0;
}

.map-canvas .maplibregl-ctrl-group {
  overflow: hidden;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  background: var(--surface);
  box-shadow: var(--shadow);
}
.map-canvas .maplibregl-ctrl-group button {
  width: var(--control-size);
  height: var(--control-size);
}
.map-canvas .maplibregl-ctrl-group button + button {
  border-top: 1px solid var(--border);
}
/* The house focus ring, only for keyboard focus, in place of MapLibre's blue glow on every tap. */
.map-canvas .maplibregl-ctrl-group button:focus,
.map-canvas .maplibregl-ctrl-attrib-button:focus {
  box-shadow: none;
}
.map-canvas .maplibregl-ctrl-group button:focus-visible,
.map-canvas .maplibregl-ctrl-attrib-button:focus-visible {
  outline: 2px solid var(--focus);
  outline-offset: -2px;
}
.map-canvas .maplibregl-ctrl-group button:not(:disabled, [aria-disabled='true']):hover {
  background: var(--surface-2);
}
.map-canvas .maplibregl-ctrl-zoom-in .maplibregl-ctrl-icon,
.map-canvas .maplibregl-ctrl-zoom-out .maplibregl-ctrl-icon,
.map-canvas .maplibregl-ctrl-locate .maplibregl-ctrl-icon,
.map-canvas .maplibregl-ctrl-shape .maplibregl-ctrl-icon {
  background: var(--text);
  mask: var(--control-icon) center / 1.125rem no-repeat;
}
.map-canvas .maplibregl-ctrl-zoom-in .maplibregl-ctrl-icon {
  --control-icon: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='1.7' stroke-linecap='round'%3E%3Cpath d='M12 6v12M6 12h12'/%3E%3C/svg%3E");
}
.map-canvas .maplibregl-ctrl-zoom-out .maplibregl-ctrl-icon {
  --control-icon: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='1.7' stroke-linecap='round'%3E%3Cpath d='M6 12h12'/%3E%3C/svg%3E");
}

/* The navigation arrow, for "go to my location". */
.map-canvas .maplibregl-ctrl-group .maplibregl-ctrl-locate .maplibregl-ctrl-icon {
  display: block;
  width: 100%;
  height: 100%;
  mask-size: 1.25rem;
  --control-icon: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='1.7' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M4 11.5 20 4l-7.5 16-1.8-6.7z'/%3E%3C/svg%3E");
}
/* The shape the button switches to: the basemap menu's folded map while on the globe, its globe while flat. */
.map-canvas .maplibregl-ctrl-group .maplibregl-ctrl-shape .maplibregl-ctrl-icon {
  display: block;
  width: 100%;
  height: 100%;
  mask-size: 1.25rem;
}
.map-canvas .maplibregl-ctrl-shape[data-shape='globe'] .maplibregl-ctrl-icon {
  --control-icon: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='1.7' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2zM9 4v14M15 6v14'/%3E%3C/svg%3E");
}
.map-canvas .maplibregl-ctrl-shape[data-shape='flat'] .maplibregl-ctrl-icon {
  --control-icon: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='1.7' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM3.6 9h16.8M3.6 15h16.8M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18'/%3E%3C/svg%3E");
}
/* Reading the location: the icon pulses until it is found or refused (dimmed still, for reduced motion). */
.map-canvas .maplibregl-ctrl-locate[aria-busy='true'] .maplibregl-ctrl-icon {
  opacity: 0.6;
}
@media (prefers-reduced-motion: no-preference) {
  .map-canvas .maplibregl-ctrl-locate[aria-busy='true'] .maplibregl-ctrl-icon {
    animation: locate-pulse 1s var(--ease) infinite alternate;
  }
}
@keyframes locate-pulse {
  to {
    opacity: 0.35;
  }
}

/* The folded attribution is the info button: a stroke "i" in text colour. On phones it is a small ghost square, with
   no border or shadow, so it stays out of the way of the larger controls. */
.map-canvas .maplibregl-ctrl-attrib.maplibregl-compact {
  box-sizing: border-box;
  min-height: 2rem;
  min-width: 2rem;
  border-radius: var(--radius);
  background: color-mix(in srgb, var(--surface) 60%, transparent);
}
.map-canvas .maplibregl-ctrl-attrib.maplibregl-compact .maplibregl-ctrl-attrib-button {
  width: 2rem;
  height: 2rem;
  border-radius: var(--radius);
  background: none;
}
.map-canvas .maplibregl-ctrl-attrib.maplibregl-compact .maplibregl-ctrl-attrib-button::before {
  content: '';
  position: absolute;
  inset: 0;
  background: var(--text);
  mask: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='1.7' stroke-linecap='round'%3E%3Ccircle cx='12' cy='12' r='8.5'/%3E%3Cpath d='M12 11v5M12 8h.01'/%3E%3C/svg%3E")
    center / 1.125rem no-repeat;
}
/* Only where a pointer hovers: on touch the fill would stay on the button after a tap. */
@media (hover: hover) {
  .map-canvas .maplibregl-ctrl-attrib.maplibregl-compact .maplibregl-ctrl-attrib-button:hover {
    background: var(--surface-2);
  }
}
.map-canvas .maplibregl-ctrl-attrib.maplibregl-compact-show {
  padding: 0.5rem 2.25rem 0.5rem 0.75rem;
}
/* Phones: folded, it is a circle, as round as the floating bottom bar under it; open credits keep their corners. */
@media (max-width: 767.98px) {
  .map-canvas .maplibregl-ctrl-attrib.maplibregl-compact:not(.maplibregl-compact-show),
  .map-canvas .maplibregl-ctrl-attrib.maplibregl-compact .maplibregl-ctrl-attrib-button {
    border-radius: 50%;
  }
}

.map-canvas .maplibregl-ctrl-attrib {
  background: color-mix(in srgb, var(--surface) 85%, transparent);
  color: var(--text-muted);
}

/* Expanded attribution must sit above the records-per-year dock, or they're hidden on mobile.
   The overlay is one stacking context, so only lift it while no panel or flyout is open. */
.app-shell:has(.bottom-dock):not(:has(.side-panel, .bottom-sheet, #filter-flyout))
  .map-canvas
  .maplibregl-ctrl-bottom-right:has(.maplibregl-compact-show) {
  z-index: 20;
}

/* A phone on its side (LANDSCAPE_PHONE_QUERY) has no height for them all, and pinching zooms, so the zoom buttons go. */
@media (orientation: landscape) and (max-height: 500px) and (pointer: coarse) {
  .map-canvas .maplibregl-ctrl-group:has(.maplibregl-ctrl-zoom-in) {
    display: none;
  }
}

/* Too narrow for the legend dock, open credits and an open side panel in a row, so the dock steps aside for the credits. */
@media (min-width: 768px) and (max-width: 1099.98px) {
  .app-shell:has(.maplibregl-compact-show):has(.side-panel:not(.collapsed, .slide-leave-active)) .bottom-dock {
    visibility: hidden;
  }
}

/* Phones: the info button sits above the bottom bar (ExplorerOverlay), which holds locate; pinching zooms, so the
   zoom buttons go, and the map's shape is in Settings. */
@media (max-width: 767.98px) {
  .map-canvas .maplibregl-ctrl-group:has(.maplibregl-ctrl-zoom-in),
  .map-canvas .maplibregl-ctrl-group:has(.maplibregl-ctrl-locate, .maplibregl-ctrl-shape) {
    display: none;
  }
  .app-shell:has(.phone-bottom-row) .map-canvas .maplibregl-ctrl-bottom-right {
    bottom: var(--phone-bar-top);
    display: flex;
    flex-direction: column;
    align-items: flex-end;
  }
  /* Analyse's timeline tray (AnalyseDialTray) sits on the bottom row, so the buttons stand on it instead. */
  .app-shell:has(.dial-tray) .map-canvas .maplibregl-ctrl-bottom-right {
    bottom: calc(var(--phone-bar-top) + var(--dial-tray-height));
  }
  /* Open credits are full width here, so they take the same margin on the left as on the right. */
  .map-canvas .maplibregl-ctrl-attrib.maplibregl-compact-show {
    margin-left: 0.75rem;
  }
  /* No room beside the legend dock here, so it steps aside while the credits are open. */
  .app-shell:has(.maplibregl-compact-show) .bottom-dock {
    visibility: hidden;
  }
}

.map-canvas .maplibregl-ctrl-attrib.maplibregl-compact-show {
  background: color-mix(in srgb, var(--surface) 92%, transparent);
}

/* On desktop the info button stands in the column of locate and zoom, so it takes their size, border and shadow.
   The 2px is the border, which the button groups carry outside their buttons. */
@media (min-width: 768px) {
  .map-canvas .maplibregl-ctrl-attrib.maplibregl-compact {
    min-width: calc(var(--control-size) + 2px);
    min-height: calc(var(--control-size) + 2px);
    border: 1px solid var(--border);
    background: var(--surface);
    box-shadow: var(--shadow);
  }
  .map-canvas .maplibregl-ctrl-attrib.maplibregl-compact .maplibregl-ctrl-attrib-button {
    width: var(--control-size);
    height: var(--control-size);
  }
  .map-canvas .maplibregl-ctrl-attrib.maplibregl-compact-show {
    padding-right: calc(var(--control-size) + 0.25rem);
  }
}

/* The map on its own: all that floats over it goes but the credits, which the basemap's and GBIF's terms ask for. */
.app-shell[data-map='full']:has(.map-only) :is(.floating-layer, .floating-layer *),
.map-only .maplibregl-ctrl-group {
  /* Pieces inside set their own visibility. */
  visibility: hidden !important;
}
/* With no panel or bottom bar to stand clear of, the credits go in the corner. */
.map-canvas.map-only .maplibregl-ctrl-bottom-right {
  bottom: 0.25rem !important;
  transform: none !important;
}

/* Pin the "i" button to the bottom so it stays put when the text wraps upwards. */
.map-canvas .maplibregl-ctrl-bottom-right .maplibregl-ctrl-attrib-button {
  top: auto;
  bottom: 0;
}

.map-canvas .maplibregl-ctrl-attrib a {
  text-decoration: underline;
  color: var(--text);
}

.map-canvas canvas:focus-visible {
  outline: 2px solid var(--focus);
  outline-offset: -2px;
}
</style>
