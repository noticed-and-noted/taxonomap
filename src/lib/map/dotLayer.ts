/** The dots on a map: a source of baked tiles (dotTiles.ts) and a layer of circles, put in under the place names. */
import type { ExpressionSpecification, LayerSpecification, Map as MlMap, VectorTileSource } from 'maplibre-gl';
import { DOT_TILE_PX, dotColour, dotOpacity } from './dotScale';
import { DOT_TILES_URL, FINEST_DOT_ZOOM } from './dotTiles';
import { GBIF_ATTRIBUTION, SPREAD_LAYER } from './style';

export const DOT_SOURCE = 'dots';
export const DOT_LAYER = 'dots';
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
const SHARED_RADIUS_PX = 1.25;

/** How far from the pointer a dot is still found, in px: more for a finger. */
const REACH_PX = { fine: 3, coarse: 10 } as const;

/** Whether a dot is from the finest tiles. */
const IS_PLACE: ExpressionSpecification = ['==', ['get', 'zoom'], FINEST_DOT_ZOOM];

/** A dot under the pointer. */
export interface MapDot {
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

function dotLayer(): LayerSpecification {
  return {
    id: DOT_LAYER,
    type: 'circle',
    source: DOT_SOURCE,
    'source-layer': DOT_TILE_LAYER,
    paint: {
      'circle-color': dotColour(),
      'circle-opacity': dotOpacity(),
      'circle-radius': dotRadius(),
      // One size all over the globe, not smaller where it curves away.
      'circle-pitch-scale': 'viewport',
    },
  };
}

/** Puts the dots on a map, over its other data and under the place names. Does nothing while a style loads. */
export function addDots(map: MlMap): void {
  if (!map.getLayer(SPREAD_LAYER) || map.getLayer(DOT_LAYER)) return;
  const order = map.getLayersOrder();
  map.addSource(DOT_SOURCE, {
    type: 'vector',
    tiles: [DOT_TILES_URL],
    maxzoom: FINEST_DOT_ZOOM,
    attribution: GBIF_ATTRIBUTION,
  });
  // MapLibre takes no size for vector tiles in the source's own options, though its circles follow one.
  map.getSource<VectorTileSource>(DOT_SOURCE)!.tileSize = DOT_TILE_PX;
  // Every tile at one zoom: the globe's far side would otherwise take coarser ones, whose larger dots show as a seam.
  map.setSourceTileLodParams(1, 1, DOT_SOURCE);
  map.addLayer(dotLayer(), order[order.indexOf(SPREAD_LAYER) + 1]);
}

/** Takes the dots off a map. */
export function removeDots(map: MlMap): void {
  if (!map.getLayer(DOT_LAYER)) return;
  map.removeLayer(DOT_LAYER);
  map.removeSource(DOT_SOURCE);
}

/** Colours the dots again, for a new ramp. */
export function paintDots(map: MlMap): void {
  if (!map.getLayer(DOT_LAYER)) return;
  map.setPaintProperty(DOT_LAYER, 'circle-color', dotColour());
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
  return busiest
    ? { records: busiest.properties['total'], isPlace: busiest.properties['zoom'] === FINEST_DOT_ZOOM }
    : null;
}
