/** The dots on a map: a source of baked tiles (dotTiles.ts) and a layer of circles, put in under the place names. */
import type { ExpressionSpecification, LayerSpecification, Map as MlMap, Source, VectorTileSource } from 'maplibre-gl';
import { dotColour, dotOpacity, dotTileSize, type DotInk } from './dotScale';
import { isPolar, type DotPoint } from './dotSquare';
import { dotTilesUrl, FINEST_DOT_ZOOM } from './dotTiles';
import { GBIF_ATTRIBUTION, SPREAD_LAYER } from './style';

export const DOT_SOURCE = 'dots';
export const DOT_LAYER = 'dots';
/** The ring around the dot picked for the panel. */
export const PICKED_DOT = 'dots-picked';
/** The layer inside the tiles, as `scripts/dots/bake.py` names it. */
const DOT_TILE_LAYER = 'dots';

/** The radius of the finest tiles' dots, each a place, in px by zoom: large enough close in to point at. */
const PLACE_RADIUS_STOPS = [
  [0, 1.2],
  [11, 1.2],
  [12, 1.8],
  [15, 4.5],
  [18, 7],
] as const;
/**
 * The radius of coarser tiles' dots at their tile's own zoom, where they are 2 px apart: just past touching, so that they
 * keep the shape of a coast. It grows with the tile as the map zooms.
 */
export const SHARED_RADIUS_PX = 1.25;

/** How far from the pointer a dot is still found, in px: more for a finger. */
export const REACH_PX = { fine: 3, coarse: 10 } as const;

/** The ring's inner radius: wide enough to see around the smallest dot. */
export const PICKED_RADIUS_PX = 9;
export const PICKED_STROKE_PX = 2;

/** Whether a dot is from the finest tiles. */
const IS_PLACE: ExpressionSpecification = ['==', ['get', 'zoom'], FINEST_DOT_ZOOM];

/** A dot under the pointer. */
export interface MapDot {
  /** Where it is, and its tile's zoom. */
  point: DotPoint;
  records: number;
  /** Whether it is one place, not several drawn as one. */
  isPlace: boolean;
}

/** The dots' radius, by the map's zoom and their tile's. */
function dotRadius(): ExpressionSpecification {
  const tileScale: ExpressionSpecification = ['^', 2, ['get', 'zoom']];
  const stops = PLACE_RADIUS_STOPS.flatMap(([zoom, placeRadius]) => [
    zoom,
    ['case', IS_PLACE, placeRadius, ['/', SHARED_RADIUS_PX * 2 ** zoom, tileScale]],
  ]);
  return ['interpolate', ['exponential', 2], ['zoom'], ...stops] as unknown as ExpressionSpecification;
}

/** The dots' radius at a zoom of the map, in px, for those drawn without MapLibre's expressions: as `dotRadius` has it. */
export function dotRadiusAt(mapZoom: number, tileZoom: number): number {
  if (tileZoom < FINEST_DOT_ZOOM) return SHARED_RADIUS_PX * 2 ** (mapZoom - tileZoom);
  const next = PLACE_RADIUS_STOPS.findIndex(([zoom]) => zoom > mapZoom);
  if (next === -1) return PLACE_RADIUS_STOPS.at(-1)![1];
  const [toZoom, toRadius] = PLACE_RADIUS_STOPS[next]!;
  const [fromZoom, fromRadius] = PLACE_RADIUS_STOPS[next - 1]!;
  const progress = (2 ** (mapZoom - fromZoom) - 1) / (2 ** (toZoom - fromZoom) - 1);
  return fromRadius + (toRadius - fromRadius) * progress;
}

const opacityOf = ({ share, ink, isHidden }: DotPaint) => (isHidden ? 0 : dotOpacity(share, ink));

function dotLayer(paint: DotPaint): LayerSpecification {
  return {
    id: DOT_LAYER,
    type: 'circle',
    source: DOT_SOURCE,
    'source-layer': DOT_TILE_LAYER,
    paint: {
      'circle-color': dotColour(paint.share, paint.ink),
      'circle-opacity': opacityOf(paint),
      'circle-radius': dotRadius(),
      // One size all over the globe, not smaller where it curves away.
      'circle-pitch-scale': 'viewport',
    },
  };
}

/** How a set of dots is coloured. */
export interface DotPaint {
  /** The set's share of all the records. */
  share: number;
  /** The ramp's colours at full strength, unless told. */
  ink?: DotInk;
  /** Whether the HDR mode draws them instead: here they are clear, but still found under the pointer. */
  isHidden?: boolean;
}

/** A set of dots to draw: every record's or a group's. */
export interface DrawnSet extends DotPaint {
  name: string;
}

type DotSource = VectorTileSource & Pick<Source, 'calculateTileZoom'>;

/** Has the map draw the tiles of a zoom, as it is zoomed now. Does nothing while the dots are off. */
export function sizeDotTiles(map: MlMap, tileZoom: number): void {
  const source = map.getSource<DotSource>(DOT_SOURCE);
  // MapLibre takes no size for vector tiles in the source's own options, though it follows one.
  if (source) source.tileSize = dotTileSize(map.getZoom(), tileZoom);
}

/**
 * Puts the dots on a map, over its other data and under the place names. Does nothing while a style loads.
 * @param tileZoom Gives the zoom of the tiles to show, asked whenever the map moves.
 */
export function addDots(map: MlMap, set: DrawnSet, tileZoom: () => number): void {
  if (!map.getLayer(SPREAD_LAYER) || map.getLayer(DOT_LAYER)) return;
  const order = map.getLayersOrder();
  map.addSource(DOT_SOURCE, {
    type: 'vector',
    tiles: [dotTilesUrl(set.name)],
    maxzoom: FINEST_DOT_ZOOM,
    attribution: GBIF_ATTRIBUTION,
  });
  const source = map.getSource<DotSource>(DOT_SOURCE)!;
  // Every tile at one zoom: the globe would otherwise pick each tile's by its distance, and swap them all as it turns.
  source.calculateTileZoom = tileZoom;
  sizeDotTiles(map, tileZoom());
  map.addLayer(dotLayer(set), order[order.indexOf(SPREAD_LAYER) + 1]);
}

function pickedLayer(): LayerSpecification {
  const token = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return {
    id: PICKED_DOT,
    type: 'circle',
    source: PICKED_DOT,
    paint: {
      'circle-color': 'transparent',
      'circle-radius': PICKED_RADIUS_PX,
      'circle-stroke-color': token('--accent'),
      'circle-stroke-width': PICKED_STROKE_PX,
      'circle-pitch-scale': 'viewport',
    },
  };
}

/** Rings the dot picked for the panel, or none: polarDots.ts rings its own. */
export function ringDot(map: MlMap, picked: readonly [lng: number, lat: number, ...unknown[]] | null): void {
  if (map.getLayer(PICKED_DOT)) {
    map.removeLayer(PICKED_DOT);
    map.removeSource(PICKED_DOT);
  }
  if (!picked || isPolar(picked[1]) || !map.getLayer(DOT_LAYER)) return;
  const [lng, lat] = picked;
  map.addSource(PICKED_DOT, { type: 'geojson', data: { type: 'Point', coordinates: [lng, lat] } });
  map.addLayer(pickedLayer());
}

/** Takes the dots off a map. */
export function removeDots(map: MlMap): void {
  if (!map.getLayer(DOT_LAYER)) return;
  ringDot(map, null);
  map.removeLayer(DOT_LAYER);
  map.removeSource(DOT_SOURCE);
}

/** Colours the dots again, for a new ramp or ink, or hides them for the HDR mode's. */
export function paintDots(map: MlMap, paint: DotPaint): void {
  if (!map.getLayer(DOT_LAYER)) return;
  map.setPaintProperty(DOT_LAYER, 'circle-color', dotColour(paint.share, paint.ink));
  map.setPaintProperty(DOT_LAYER, 'circle-opacity', opacityOf(paint));
}

/** The point of a feature nearest a place: a tile's dots with as many records as each other are one feature. */
function nearestPoint(geometry: GeoJSON.Geometry, lng: number, lat: number): [number, number] {
  const points = (
    geometry.type === 'Point' ? [geometry.coordinates] : (geometry as GeoJSON.MultiPoint).coordinates
  ) as [number, number][];
  const squash = Math.cos((lat * Math.PI) / 180);
  const distance = ([pointLng, pointLat]: [number, number]) => Math.hypot((pointLng - lng) * squash, pointLat - lat);
  return points.reduce((nearest, point) => (distance(point) < distance(nearest) ? point : nearest));
}

/** The dot at a point on the screen, the busiest of any there. */
export function dotAt(map: MlMap, { x, y }: { x: number; y: number }, pointer: keyof typeof REACH_PX): MapDot | null {
  if (!map.getLayer(DOT_LAYER)) return null;
  const reach = REACH_PX[pointer];
  const found = map.queryRenderedFeatures(
    [
      [x - reach, y - reach],
      [x + reach, y + reach],
    ],
    { layers: [DOT_LAYER] },
  );
  const [busiest] = found.sort((left, right) => right.properties['total'] - left.properties['total']);
  if (!busiest) return null;
  const { total: records, zoom } = busiest.properties as { total: number; zoom: number };
  const { lng, lat } = map.unproject([x, y]);
  return { records, isPlace: zoom === FINEST_DOT_ZOOM, point: [...nearestPoint(busiest.geometry, lng, lat), zoom] };
}
