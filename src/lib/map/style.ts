/**
 * The map's MapLibre style: a basemap with our data drawn over it. Pure
 * functions of their inputs (theme colours, hex cells, GeoJSON), so the
 * MapCanvas island only gathers inputs and wires events.
 */
import type {
  ExpressionSpecification,
  FillLayerSpecification,
  FilterSpecification,
  GeoJSONSource,
  LayerSpecification,
  Map as MlMap,
  MapGeoJSONFeature,
  StyleSpecification,
  VectorSourceSpecification,
  VisibilitySpecification,
} from 'maplibre-gl';
import { BASEMAPS, plainStyleUrl, type BasemapId, type RasterDef, type Theme } from '~/lib/basemaps';
import { polygonToWkt } from '~/lib/gbif';
import { circleRing } from '~/lib/gbif/params';
import { RATE_THRESHOLDS, SHARE_THRESHOLDS, SPECIES_SHARE_THRESHOLDS } from '~/lib/analyse/effort';
import { SPREAD_GRID_LEVEL } from '~/lib/analyse/spread';
import { rampColors, thresholdsAt } from '~/lib/ramp';
import { DEFAULT_HEX_OPACITY } from '~/stores/hex-opacity';
import type { HexGeometry } from '~/stores/map-messages';
import { HEX_TILE_LAYER, MAX_LEVEL } from './occGrid';
import type { RecordPlace } from './recordPlace';

export const EMPTY: GeoJSON.FeatureCollection = { type: 'FeatureCollection', features: [] };

/** The zoom the record's area layers show from before an area has set its own (see recordZoom.ts). */
export const RECORD_MIN_ZOOM = 7;
export const RECORD_DOT_LAYER = 'selected-record';
/** The record's area (its footprint, uncertainty circle or obscured square): its fill and dashed edge. */
export const RECORD_AREA_LAYERS = ['record-area', 'record-edge'] as const;
const RECORD_DOT_RADIUS_PX = 6;
/** Across, an area this small is covered by the record's dot. */
export const RECORD_DOT_DIAMETER_PX = RECORD_DOT_RADIUS_PX * 2;
const RECORD_DOT_STROKE_PX = 3;
/** Marks the record's feature in the `selected` source, so its area isn't drawn as the cell outline. */
const RECORD_PART = 'record';
/** Marks the outline of the hexagon the Stats tab rates. */
const RATED_PART = 'rated';
const IS_RECORD_AREA: ExpressionSpecification = [
  'all',
  ['in', ['geometry-type'], ['literal', ['Polygon', 'MultiPolygon']]],
  ['==', ['get', 'part'], RECORD_PART],
];
/** Glyphs for raster basemaps, which bring none of their own. */
const GLYPHS = 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf';

/** How much of their opacity the hexes lose by zoom 8. */
const CLOSE_IN_FADE = 0.15;
const FADE_FULL_ZOOM = 8;

/**
 * The hexes' opacity at a zoom: a touch more see-through closer in, where the basemap matters more.
 * @param strength Their opacity zoomed out, the viewer's map setting.
 */
export function occOpacity(zoom: number, strength = DEFAULT_HEX_OPACITY): number {
  return strength * (1 - CLOSE_IN_FADE * Math.min(1, Math.max(0, zoom / FADE_FULL_ZOOM)));
}

/**
 * The hexes' fill opacity by zoom, for a style or `setPaintProperty`.
 * @param strength Their opacity zoomed out, the viewer's map setting.
 */
export function occOpacityPaint(strength = DEFAULT_HEX_OPACITY): ExpressionSpecification {
  return [
    'interpolate',
    ['linear'],
    ['zoom'],
    0,
    occOpacity(0, strength),
    FADE_FULL_ZOOM,
    occOpacity(FADE_FULL_ZOOM, strength),
  ];
}

/** Theme colours from the CSS custom properties. */
export interface MapColors {
  accent: string;
  accentContrast: string;
  bg: string;
  /** The plain basemap's land fill. */
  land: string;
  text: string;
  /** The HDR mode's black map: the line of its coast, and of what else it draws on land. */
  coast?: string;
  /** How solid place names are, if not as usual. */
  nameOpacity?: number;
  /** False hides the basemap's place names, which stay in the style for the share card to show. */
  hasNames?: boolean;
}

/** The layers drawing each source that is often empty, which are hidden while it is (`drawOverlay`). */
const LAYERS_OF_SOURCE: Readonly<Record<string, readonly string[]>> = {
  spread: ['spread-fill'],
  hover: ['hover-line'],
  selected: ['selected-line', 'record-area', 'record-edge', 'selected-record'],
  near: ['near-area', 'near-edge', 'near-pin'],
  areas: ['areas-fill', 'areas-edge', 'areas-draft', 'areas-corner', 'areas-name'],
};

/**
 * Shows a source's layers, or hides them while it is empty: MapLibre clips every shown source to its tiles twice a
 * frame, empty or not, which with four empty ones was over half of a frame's draw calls.
 * @param source One of our sources; the hexes' own (`occ`) is left as it is.
 */
export function showOverlay(
  map: Pick<MlMap, 'getLayer' | 'setLayoutProperty'>,
  source: string,
  isShown: boolean,
): void {
  for (const id of LAYERS_OF_SOURCE[source] ?? [])
    if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', isShown ? 'visible' : 'none');
}

/** Replaces one of our sources' data, if the style has that source yet, and shows its layers while it holds any. */
export function drawOverlay(map: MlMap, source: string, data: GeoJSON.FeatureCollection): void {
  const target = map.getSource<GeoJSONSource>(source);
  if (!target) return;
  void target.setData(data);
  showOverlay(map, source, data.features.length > 0);
}

/** What our sources start with when the style is (re)built. */
export interface OverlayData {
  /** The occurrence hexes' tiles (lib/map/hexSource.ts); null with none yet. */
  hexes: HexTiles | null;
  selected: GeoJSON.FeatureCollection;
  near: GeoJSON.FeatureCollection;
}

/**
 * Log bins for cells at this grid level (see lib/ramp.ts); matches the legend.
 * @param scale Multiplies each cell's records first, to even out how much a month is recorded (see lib/analyse/months.ts).
 * @param peak Fits the bins to this density; null for the fixed ones.
 */
export function fillColor(level: number, scale = 1, peak: number | null = null): ExpressionSpecification {
  const colors = rampColors();
  const total = scale === 1 ? ['get', 'total'] : ['*', ['get', 'total'], scale];
  const step: unknown[] = ['step', total, colors[0]];
  thresholdsAt(level, peak).forEach((threshold, index) => step.push(threshold, colors[index + 1]));
  return step as ExpressionSpecification;
}

/** Every grid level the occurrence hexes come at. */
const HEX_LEVELS = [...Array(MAX_LEVEL + 1).keys()];

/**
 * The occurrence hexes' colours, each cell binned for its own grid level: as zooming changes the level, the old cells
 * stay up until the new ones land, and binning them all for the new level would flash them another colour meanwhile.
 * @param scale As `fillColor`.
 * @param peak As `fillColor`.
 */
export function hexFillColor(scale = 1, peak: number | null = null): ExpressionSpecification {
  const [finest, ...coarser] = [...HEX_LEVELS].reverse();
  const branches = coarser.flatMap((level) => [level, fillColor(level, scale, peak)]);
  return [
    'match',
    ['get', 'level'],
    ...branches,
    fillColor(finest!, scale, peak),
  ] as unknown as ExpressionSpecification;
}

/** One of the two places the style has for occurrence hexes (see hexSource.ts). */
export interface HexSlot {
  source: string;
  layer: string;
}

/** The hexes' two places: one shows a set of hexes while the next loads unseen in the other. */
export const HEX_SLOTS = [
  { source: 'occ', layer: 'occ-fill' },
  { source: 'occ-next', layer: 'occ-next-fill' },
] as const satisfies readonly HexSlot[];

/** A set of hexes as vector tiles: their URL template, and the grid level, their finest zoom. */
export interface HexTiles {
  url: string;
  level: number;
}

/** What a style starts with before there are hexes: tiles that no map answers, so they are empty. */
const NO_HEXES: HexTiles = { url: 'hexes://0/0/{z}/{x}/{y}', level: 0 };

/** An opacity no viewer's setting gives (theirs is always an expression), so it marks the slot that isn't shown. */
const UNSEEN = 0;

/** The slot whose hexes are shown (or would be, were they not hidden under Spread); undefined with no style in. */
export function shownHexSlot(map: Pick<MlMap, 'getLayer' | 'getPaintProperty'>): HexSlot | undefined {
  return HEX_SLOTS.find(({ layer }) => map.getLayer(layer) && map.getPaintProperty(layer, 'fill-opacity') !== UNSEEN);
}

/** Shows the hexes, or hides them under Spread's cells. */
export function setHexesVisible(
  map: Pick<MlMap, 'getLayer' | 'getPaintProperty' | 'setLayoutProperty'>,
  isVisible: boolean,
): void {
  const shown = shownHexSlot(map);
  if (shown) map.setLayoutProperty(shown.layer, 'visibility', isVisible ? 'visible' : 'none');
}

/**
 * How far the map's hex tiles stop short of the grid level's zoom. Tiles twice as wide as GBIF's reach further past
 * the view's edges, so a pan or a zoom out finds cells already there, and there are a quarter as many to draw.
 */
const ZOOMS_BELOW_LEVEL = 1;

/** A slot's source for a set of hexes. */
export function hexSourceSpec({ url, level }: HexTiles): VectorSourceSpecification {
  return {
    type: 'vector',
    tiles: [url],
    maxzoom: Math.max(0, level - ZOOMS_BELOW_LEVEL),
    attribution: GBIF_ATTRIBUTION,
  };
}

type FillPaint = NonNullable<FillLayerSpecification['paint']>;

/** How a slot's hexes are drawn. */
interface HexLook {
  color: FillPaint['fill-color'];
  opacity: FillPaint['fill-opacity'];
  visibility: VisibilitySpecification;
  filter?: FilterSpecification;
}

/** A slot's layer. */
export function hexLayer(slot: HexSlot, { color, opacity, visibility, filter }: HexLook): FillLayerSpecification {
  return {
    id: slot.layer,
    type: 'fill',
    source: slot.source,
    'source-layer': HEX_TILE_LAYER,
    ...(filter && { filter }),
    layout: { visibility },
    paint: {
      'fill-color': color,
      'fill-opacity': opacity,
      // The slots trade places in one frame; a fade would show both sets, or neither.
      'fill-opacity-transition': { duration: 0 },
      'fill-antialias': true,
    },
  } as FillLayerSpecification;
}

/** Spread's cells' fill layer. */
export const SPREAD_LAYER = 'spread-fill';

/** How the hexes are coloured, and which are drawn. */
export interface HexPaint {
  /** Coloured by their share of a baseline's records rather than their own count. */
  isShare: boolean;
  /** Multiplies each cell's records first (Migration's average month); null for none. */
  recordScale: number | null;
  /** The density the bins are fitted to when filters are on (`$densityPeak`); null for the fixed bins. */
  peak: number | null;
  /** Hexes with fewer records aren't drawn (Analyse's setting on Migration); null draws them all. */
  minRecords: number | null;
}

/** Colours the hexes and hides those below the minimum, in whichever slots the map's style has. */
export function paintHexLayer(map: Pick<MlMap, 'getLayer' | 'setPaintProperty' | 'setFilter'>, paint: HexPaint): void {
  const colour = paint.isShare ? shareFillColor() : hexFillColor(paint.recordScale ?? 1, paint.peak);
  // Clearing with null lays out every tile again even when there is no filter; undefined doesn't.
  const filter: FilterSpecification | undefined =
    paint.minRecords === null ? undefined : ['>=', ['get', 'total'], paint.minRecords];
  for (const { layer } of HEX_SLOTS) {
    if (!map.getLayer(layer)) continue;
    map.setPaintProperty(layer, 'fill-color', colour);
    map.setFilter(layer, filter);
  }
}

/** Bins for cells coloured by their share of a baseline's records (Analyse adjusted for recording effort). */
export function shareFillColor(): ExpressionSpecification {
  return binnedFillColor('share', SHARE_THRESHOLDS);
}

/** Log bins over a cell property, from the ramp's first colour below the first threshold. */
function binnedFillColor(property: string, thresholds: readonly number[]): ExpressionSpecification {
  const colors = rampColors();
  const step: unknown[] = ['step', ['coalesce', ['get', property], 0], colors[0]];
  thresholds.forEach((threshold, index) => step.push(threshold, colors[index + 1]));
  return step as ExpressionSpecification;
}

/** The ramp stop (`--ramp-N`) for Spread's new cells, as `--spread-new` in tokens.css: the lightest fades into paper. */
const NEW_CELL_STOP = { dark: 7, light: 5 } as const;

/**
 * Analyse's spread cells: as a heat map, by records per cell (`total`), share of the group's (`share`) or the
 * species' own records (`speciesShare`) or records per million (`rate`); otherwise those first recorded in the year light and those recorded before it dark.
 * @param theme The page theme, which sets the new cells' stop; the map repaints with it once a style loads.
 * @param level The cells' grid level, whose bins colour records per cell.
 */
export function spreadFillColor(theme: Theme = 'dark', level = SPREAD_GRID_LEVEL): ExpressionSpecification {
  const colors = rampColors();
  const byFirstRecord: ExpressionSpecification = [
    'match',
    ['get', 'state'],
    'new',
    colors[NEW_CELL_STOP[theme] - 1]!,
    colors[1]!,
  ];
  return [
    'case',
    ['has', 'total'],
    fillColor(level),
    ['has', 'share'],
    shareFillColor(),
    ['has', 'rate'],
    binnedFillColor('rate', RATE_THRESHOLDS),
    ['has', 'speciesShare'],
    binnedFillColor('speciesShare', SPECIES_SHARE_THRESHOLDS),
    byFirstRecord,
  ];
}

/** The sources our layers draw, whatever the basemap. */
export const OVERLAY_SOURCES: readonly string[] = ['occ', 'occ-next', 'spread', 'hover', 'selected', 'near', 'areas'];

/** GBIF's credit, on each source that draws its records: MapLibre credits only the sources whose layers show. */
export const GBIF_ATTRIBUTION = 'Occurrence data © <a href="https://www.gbif.org">GBIF.org</a> and data publishers';

/**
 * How far past its edge, in px, each map tile takes in cells: enough for their outlines' antialiasing. MapLibre's own
 * 128 px gives every tile over twice the cells it shows, all drawn (then clipped away) each frame.
 */
const CELL_TILE_BUFFER_PX = 8;

/** Our data sources, shared by every basemap. */
function overlaySources(data: OverlayData): StyleSpecification['sources'] {
  return {
    [HEX_SLOTS[0].source]: hexSourceSpec(data.hexes ?? NO_HEXES),
    [HEX_SLOTS[1].source]: hexSourceSpec(NO_HEXES),
    // Unsimplified: zoomed out, Spread's cells are a few pixels wide, and simplifying each on its own opens gaps between them.
    // Cell ids, so a new year sends only what changed.
    spread: {
      type: 'geojson',
      data: EMPTY,
      promoteId: 'id',
      buffer: CELL_TILE_BUFFER_PX,
      attribution: GBIF_ATTRIBUTION,
      tolerance: 0,
    },
    hover: { type: 'geojson', data: EMPTY },
    selected: { type: 'geojson', data: data.selected },
    near: { type: 'geojson', data: data.near },
    // Filled in once the style loads, by the areas' own drawing (see areaMap.ts).
    areas: { type: 'geojson', data: EMPTY },
  };
}

/** The occurrence layers, drawn below basemap labels. */
function dataLayers(): LayerSpecification[] {
  return [
    hexLayer(HEX_SLOTS[0], { color: hexFillColor(), opacity: occOpacityPaint(), visibility: 'visible' }),
    hexLayer(HEX_SLOTS[1], { color: hexFillColor(), opacity: UNSEEN, visibility: 'none' }),
    {
      id: SPREAD_LAYER,
      type: 'fill',
      source: 'spread',
      paint: {
        'fill-color': spreadFillColor(),
        'fill-opacity': occOpacityPaint(),
      },
    },
  ];
}

/**
 * The expanded record: a ring, not a filled dot, so it never reads as the near-me pin; its area is
 * dashed like the near-me circle, as both mean "somewhere in here".
 */
function recordLayers(accent: string, bg: string): LayerSpecification[] {
  const base = { source: 'selected', minzoom: RECORD_MIN_ZOOM } as const;
  return [
    {
      ...base,
      id: RECORD_AREA_LAYERS[0],
      type: 'fill',
      filter: IS_RECORD_AREA,
      paint: { 'fill-color': accent, 'fill-opacity': 0.12 },
    },
    {
      ...base,
      id: RECORD_AREA_LAYERS[1],
      type: 'line',
      filter: IS_RECORD_AREA,
      paint: { 'line-color': accent, 'line-width': 2, 'line-dasharray': [3, 2] },
    },
    {
      // The dot marks the record at every zoom: in a cell, around a pin or on its own.
      source: 'selected',
      id: RECORD_DOT_LAYER,
      type: 'circle',
      filter: ['==', ['geometry-type'], 'Point'],
      paint: {
        'circle-color': bg,
        'circle-radius': RECORD_DOT_RADIUS_PX,
        'circle-stroke-color': accent,
        'circle-stroke-width': RECORD_DOT_STROKE_PX,
      },
    },
  ];
}

/** OpenFreeMap's text face, which its glyph server and every basemap style have. */
const AREA_NAME_FONT = ['Noto Sans Regular'];

/** What a feature of the `areas` source draws: an area, the area being drawn, or one of its corners so far. */
export type AreaPart = 'area' | 'draft' | 'corner';

const isAreaPart = (part: AreaPart): ExpressionSpecification => ['==', ['get', 'part'], part];
const byAreaSelected = <Value>(selected: Value, other: Value): ExpressionSpecification =>
  ['case', ['get', 'isSelected'], selected, other] as unknown as ExpressionSpecification;

/** Areas mode's areas (the selected one in accent, with a heavier edge), named, and the one being drawn, dashed. */
function areaLayers({ accent, bg, text }: Pick<MapColors, 'accent' | 'bg' | 'text'>): LayerSpecification[] {
  const layer = (part: AreaPart) => ({ source: 'areas', filter: isAreaPart(part) });
  const colour = byAreaSelected(accent, text);
  return [
    { ...layer('area'), id: 'areas-fill', type: 'fill', paint: { 'fill-color': colour, 'fill-opacity': 0.1 } },
    {
      ...layer('area'),
      id: 'areas-edge',
      type: 'line',
      paint: { 'line-color': colour, 'line-width': byAreaSelected(3, 1.5) },
    },
    {
      ...layer('draft'),
      id: 'areas-draft',
      type: 'line',
      paint: { 'line-color': accent, 'line-width': 2, 'line-dasharray': [2, 1.5] },
    },
    {
      ...layer('corner'),
      id: 'areas-corner',
      type: 'circle',
      paint: { 'circle-color': bg, 'circle-radius': 5, 'circle-stroke-color': accent, 'circle-stroke-width': 2 },
    },
    {
      ...layer('area'),
      id: 'areas-name',
      type: 'symbol',
      layout: { 'text-field': ['get', 'name'], 'text-font': AREA_NAME_FONT, 'text-size': 13 },
      paint: { 'text-color': text, 'text-halo-color': bg, 'text-halo-width': 1.6 },
    },
  ];
}

/** The outline of the hexagon the Stats tab rates: dashed, as the picked cell inside it has the solid line. */
function ratedLayer(text: string): LayerSpecification {
  return {
    id: 'rated-line',
    type: 'line',
    source: 'selected',
    filter: ['==', ['get', 'part'], RATED_PART],
    paint: { 'line-color': text, 'line-width': 2, 'line-dasharray': [2, 1.5] },
  };
}

/** The outline of the hex under the pointer. */
export const HOVER_LAYER = 'hover-line';
/** The outline of the picked hex. */
export const SELECTED_LAYER = 'selected-line';

/** Hover, selection and "near me" layers, drawn above everything. */
function topLayers({ accent, bg, text }: MapColors): LayerSpecification[] {
  return [
    { id: HOVER_LAYER, type: 'line', source: 'hover', paint: { 'line-color': text, 'line-width': 1.5 } },
    ratedLayer(text),
    {
      id: SELECTED_LAYER,
      type: 'line',
      source: 'selected',
      filter: ['all', ['==', ['geometry-type'], 'Polygon'], ['!', ['has', 'part']]],
      paint: { 'line-color': accent, 'line-width': 3 },
    },
    {
      id: 'near-area',
      type: 'fill',
      source: 'near',
      filter: ['==', ['geometry-type'], 'Polygon'],
      paint: { 'fill-color': accent, 'fill-opacity': 0.08 },
    },
    {
      id: 'near-edge',
      type: 'line',
      source: 'near',
      filter: ['==', ['geometry-type'], 'Polygon'],
      paint: { 'line-color': accent, 'line-width': 2, 'line-dasharray': [2, 1.5] },
    },
    {
      id: 'near-pin',
      type: 'circle',
      source: 'near',
      filter: ['==', ['geometry-type'], 'Point'],
      paint: { 'circle-color': accent, 'circle-radius': 7, 'circle-stroke-color': bg, 'circle-stroke-width': 3 },
    },
    ...areaLayers({ accent, bg, text }),
    ...recordLayers(accent, bg),
  ];
}

/** The layers of the sources that start empty: hover's and Spread's always do. */
function hiddenLayers({ selected, near }: OverlayData): Set<string> {
  const starting: Record<string, GeoJSON.FeatureCollection> = { spread: EMPTY, hover: EMPTY, selected, near };
  const empty = Object.keys(starting).filter((source) => !starting[source]!.features.length);
  return new Set(empty.flatMap((source) => LAYERS_OF_SOURCE[source]!));
}

/** Our data sources and layers, shared by every basemap. */
export function overlay(
  colors: MapColors,
  data: OverlayData,
): {
  sources: StyleSpecification['sources'];
  data: LayerSpecification[];
  top: LayerSpecification[];
} {
  const sources = overlaySources(data);
  const hidden = hiddenLayers(data);
  const hideEmpty = (layer: LayerSpecification): LayerSpecification =>
    hidden.has(layer.id) ? ({ ...layer, layout: { visibility: 'none' } } as LayerSpecification) : layer;
  return { sources, data: dataLayers().map(hideEmpty), top: topLayers(colors).map(hideEmpty) };
}

const styleCache = new Map<string, Promise<StyleSpecification | null>>();

/** Fetch (once) a vector basemap style; null if it cannot be loaded. */
export function fetchStyle(url: string): Promise<StyleSpecification | null> {
  let pending = styleCache.get(url);
  if (!pending) {
    pending = fetch(url)
      .then((response) => (response.ok ? (response.json() as Promise<StyleSpecification>) : null))
      .catch(() => null);
    styleCache.set(url, pending);
  }
  return pending;
}

/** Roads, rivers and the like, which show through the semi-transparent hexes and so are kept for close zooms. */
const DETAIL_LINE_LAYER = /waterway|highway|road|railway|aeroway/;
const DETAIL_LINE_MIN_ZOOM = 8;
/** Below this zoom only country and continent names are shown, to keep the data readable. */
const LABEL_MIN_ZOOM = 5;
const NAME_OPACITY = 0.9;
const MAJOR_LABEL_LAYER = /country|continent/;

/** Dark-style fills drawn near-black to match its background, which would show as holes on lifted land. */
const DARK_LAND_FILL_LAYER = /ice_shelf|glacier|residential|pier/;

/** On the dark style, land fills take the land colour and water sinks to the page background, so land reads lighter. */
function themeDarkFill(layer: FillLayerSpecification, { bg, land }: MapColors): LayerSpecification {
  if (layer.id === 'water') return { ...layer, paint: { ...layer.paint, 'fill-color': bg } };
  if (DARK_LAND_FILL_LAYER.test(layer.id)) return { ...layer, paint: { ...layer.paint, 'fill-color': land } };
  return layer;
}

const COAST_WIDTH_PX = 0.7;
const NIGHT_LINE_OPACITY = 0.5;

/** The edge of the water, as a line. */
function coastLayer(water: FillLayerSpecification, coast: string): LayerSpecification {
  const { source, 'source-layer': sourceLayer, filter } = water;
  return {
    id: 'coast',
    type: 'line',
    source,
    ...(sourceLayer && { 'source-layer': sourceLayer }),
    ...(filter && { filter }),
    paint: { 'line-color': coast, 'line-width': COAST_WIDTH_PX },
  };
}

/** The black map's own look: land all of one colour, with roads and borders fainter than the coast. */
function nightLayers(layers: LayerSpecification[], { bg, land, coast }: MapColors): LayerSpecification[] {
  if (!coast) return layers;
  return layers.flatMap((layer): LayerSpecification[] => {
    if (layer.type === 'line')
      return [{ ...layer, paint: { ...layer.paint, 'line-color': coast, 'line-opacity': NIGHT_LINE_OPACITY } }];
    if (layer.type !== 'fill') return [layer];
    const isWater = layer.id === 'water';
    // `fill-pattern` would draw over the colour.
    const { 'fill-pattern': _pattern, ...paint } = layer.paint ?? {};
    const filled = { ...layer, paint: { ...paint, 'fill-color': isWater ? bg : land } };
    return isWater ? [filled, coastLayer(layer, coast)] : [filled];
  });
}

/** Restyles one basemap layer for the app's theme: flat land, quieter details, haloed labels. */
function themeBasemapLayer(layer: LayerSpecification, colors: MapColors, theme: Theme): LayerSpecification {
  const { bg, land, text, nameOpacity = NAME_OPACITY, hasNames = true } = colors;
  if (layer.type === 'background') return { ...layer, paint: { ...layer.paint, 'background-color': land } };
  if (theme === 'dark' && layer.type === 'fill') return themeDarkFill(layer, colors);
  if (layer.type === 'line' && DETAIL_LINE_LAYER.test(layer.id)) {
    return { ...layer, minzoom: Math.max(layer.minzoom ?? 0, DETAIL_LINE_MIN_ZOOM) };
  }
  if (layer.type === 'symbol') {
    const isMajor = MAJOR_LABEL_LAYER.test(layer.id);
    return {
      ...layer,
      ...(!isMajor && { minzoom: Math.max(layer.minzoom ?? 0, LABEL_MIN_ZOOM) }),
      ...(!hasNames && { layout: { ...layer.layout, visibility: 'none' } }),
      // Labels sit on top of the data, so give them theme colours and a halo.
      paint: {
        ...layer.paint,
        'text-color': text,
        'text-halo-color': bg,
        'text-halo-width': 1.4,
        'text-opacity': nameOpacity,
      },
    };
  }
  return layer;
}

/** The atmosphere's strength by zoom: a glow round the globe's rim, gone by zoom 7. */
const ATMOSPHERE_STOPS = [
  [0, 0.6],
  [5, 0.2],
  [7, 0],
] as const;
/** How soon after the globe fills the canvas the atmosphere is off. */
const ATMOSPHERE_CUT_ZOOMS = 0.01;

/** The atmosphere's strength at a zoom within ATMOSPHERE_STOPS. */
function atmosphereAt(zoom: number): number {
  const next = ATMOSPHERE_STOPS.findIndex(([stopZoom]) => stopZoom > zoom);
  const [fromZoom, from] = ATMOSPHERE_STOPS[next - 1]!;
  const [toZoom, to] = ATMOSPHERE_STOPS[next]!;
  return from + ((to - from) * (zoom - fromZoom)) / (toZoom - fromZoom);
}

/**
 * The atmosphere by zoom, off once the rim it glows round is outside the canvas: MapLibre works it out for every
 * pixel, so left on it is a large part of a frame's drawing and shows nothing.
 * @param fillsFromZoom The zoom from which the globe fills the canvas (`globeFillsFromZoom`).
 */
export function atmosphereBlend(fillsFromZoom = Infinity): ExpressionSpecification {
  const stops = ATMOSPHERE_STOPS.filter(([zoom]) => zoom < fillsFromZoom).flat();
  const cut =
    fillsFromZoom < ATMOSPHERE_STOPS.at(-1)![0]
      ? [fillsFromZoom, atmosphereAt(fillsFromZoom), fillsFromZoom + ATMOSPHERE_CUT_ZOOMS, 0]
      : [];
  return ['interpolate', ['linear'], ['zoom'], ...stops, ...cut] as unknown as ExpressionSpecification;
}

/** Globe projection with a sky that melts into the page background. */
function globeSettings(bg: string): Pick<StyleSpecification, 'projection' | 'sky'> {
  return {
    projection: { type: 'globe' },
    sky: {
      'sky-color': bg,
      'horizon-color': bg,
      'fog-color': bg,
      'atmosphere-blend': atmosphereBlend(),
    },
  };
}

/** The loaded vector style with our data above all its non-label layers, and its labels and our selections on top. */
function spliceOverlay(
  base: StyleSpecification,
  colors: MapColors,
  data: OverlayData,
  theme: Theme,
): StyleSpecification {
  const ours = overlay(colors, data);
  const layers = base.layers.map((layer) => themeBasemapLayer(layer, colors, theme));
  // Not a cut at the first label: OpenFreeMap's dark style puts water names before its roads and buildings.
  const shapes = nightLayers(
    layers.filter((layer) => layer.type !== 'symbol'),
    colors,
  );
  const labels = layers.filter((layer) => layer.type === 'symbol');
  return {
    ...base,
    ...globeSettings(colors.bg),
    sources: { ...base.sources, ...ours.sources },
    layers: [...shapes, ...ours.data, ...labels, ...ours.top],
  };
}

/** The raster basemap as a style source. */
function rasterSource(raster: RasterDef): StyleSpecification['sources'][string] {
  const { tiles, tileSize, maxzoom, attribution } = raster;
  return { type: 'raster', tiles, tileSize, maxzoom, attribution };
}

const RASTER_LAYER: LayerSpecification = {
  id: 'base',
  type: 'raster',
  source: 'base',
  paint: { 'raster-opacity': 0.9 },
};

/** A plain background (under a raster basemap, if there is one) with our layers on top. */
function plainStyle(raster: RasterDef | null, colors: MapColors, data: OverlayData): StyleSpecification {
  const ours = overlay(colors, data);
  return {
    version: 8,
    glyphs: GLYPHS,
    ...globeSettings(colors.bg),
    sources: { ...(raster && { base: rasterSource(raster) }), ...ours.sources },
    layers: [
      { id: 'background', type: 'background', paint: { 'background-color': colors.bg } },
      ...(raster ? [RASTER_LAYER] : []),
      ...ours.data,
      ...ours.top,
    ],
  };
}

/** A vector style cut down to its background and labels, with the raster basemap between them. */
function rasterUnderLabels(base: StyleSpecification, raster: RasterDef): StyleSpecification {
  const backgrounds = base.layers.filter((layer) => layer.type === 'background');
  const labels = base.layers.filter((layer) => layer.type === 'symbol');
  return {
    ...base,
    sources: { ...base.sources, base: rasterSource(raster) },
    layers: [...backgrounds, RASTER_LAYER, ...labels],
  };
}

/**
 * The basemap's own style with our layers spliced in (data below its labels,
 * selections above everything). Raster basemaps get the plain style's labels
 * on top; without a loadable vector style, labels are left out.
 * @param loadStyle Fetches a vector style by URL; overridable for tests.
 */
export async function buildStyle(
  basemap: BasemapId,
  theme: Theme,
  colors: MapColors,
  data: OverlayData,
  loadStyle: (url: string) => Promise<StyleSpecification | null> = fetchStyle,
): Promise<StyleSpecification> {
  const source = BASEMAPS[basemap].source(theme);
  if (source.kind === 'vector') {
    const base = await loadStyle(source.styleUrl);
    return base ? spliceOverlay(base, colors, data, theme) : plainStyle(null, colors, data);
  }
  // Raster basemaps borrow the plain map's labels, so place names read the same on both.
  const labels = await loadStyle(plainStyleUrl(theme));
  return labels
    ? spliceOverlay(rasterUnderLabels(labels, source), colors, data, theme)
    : plainStyle(source, colors, data);
}

/** Pin and radius circle for "near me". */
export function nearGeoJson(at: { lat: number; lng: number } | null, radiusKm: number): GeoJSON.FeatureCollection {
  if (!at) return EMPTY;
  return {
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature',
        properties: {},
        geometry: { type: 'Polygon', coordinates: [circleRing(at.lat, at.lng, radiusKm)] },
      },
      { type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: [at.lng, at.lat] } },
    ],
  };
}

/**
 * Outline of the selected cell, the place of the record expanded in its list (lib/map/recordPlace.ts), and the hexagon
 * its Stats tab rates.
 */
export function selectedGeoJson(
  geometry: Pick<HexGeometry, 'ring'> | null,
  record: RecordPlace | null = null,
  ratedRing: [number, number][] | null = null,
): GeoJSON.FeatureCollection {
  if (!geometry && !record && !ratedRing) return EMPTY;
  const features: GeoJSON.Feature[] = [];
  if (ratedRing)
    features.push({
      type: 'Feature',
      properties: { part: RATED_PART },
      geometry: { type: 'Polygon', coordinates: [ratedRing] },
    });
  if (geometry)
    features.push({ type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [geometry.ring] } });
  // The area goes first so the dot draws over its edge.
  for (const part of [record?.area, record?.point])
    if (part) features.push({ type: 'Feature', properties: { part: RECORD_PART }, geometry: part });
  return { type: 'FeatureCollection', features };
}

type HexFeature = Pick<MapGeoJSONFeature, 'geometry' | 'properties'>;

/** Each feature's geometry, built once: the map asks it of every drawn cell on every draw once one is known empty. */
const geometries = new WeakMap<HexFeature, HexGeometry | null>();

/** A hex feature's outer ring, WKT and tile count, or null if it has no usable ring; the feature must not change after. */
export function geometryOf(feature: HexFeature): HexGeometry | null {
  if (!geometries.has(feature)) geometries.set(feature, buildGeometry(feature));
  return geometries.get(feature)!;
}

function buildGeometry(feature: HexFeature): HexGeometry | null {
  const geometry = feature.geometry;
  const ring =
    geometry.type === 'Polygon'
      ? geometry.coordinates[0]
      : geometry.type === 'MultiPolygon'
        ? geometry.coordinates[0]?.[0]
        : undefined;
  if (!ring || ring.length < 4) return null;
  const points = ring.map((position) => [position[0] as number, position[1] as number] as [number, number]);
  const { total = 0, level = 0 } = feature.properties;
  return { ring: points, wkt: polygonToWkt(points), level: Number(level), tileTotal: Number(total) };
}
