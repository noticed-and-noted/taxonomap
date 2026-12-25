/**
 * Where places fall on the map's canvas, allowing for the globe: a place on
 * the far side still projects to a pixel, and a pixel past the globe's rim
 * still unprojects to a place, so both are checked by a round trip.
 */
import type { Map as MlMap } from 'maplibre-gl';

import { globeView, type GlobeView } from './globeView';
import type { LngLat } from './occGrid';
import type { CoveredEdges } from './recordFit';
import type { Bbox } from './taxonView';

/** How far, in degrees, a place may drift on its way to the screen and back and still count as on the near side. */
const ROUND_TRIP_DEGREES = 0.5;
/** How far, in px, a pixel may drift on its way to the globe and back and still count as on it. */
const ROUND_TRIP_PX = 1;

/**
 * The place under a pixel, or null when the pixel is off the globe
 * (there unproject snaps to the horizon, so the pixel does not round-trip).
 */
export function placeAt(map: MlMap, pixelX: number, pixelY: number): LngLat | null {
  const position = map.unproject([pixelX, pixelY]);
  const back = map.project(position);
  return Math.hypot(back.x - pixelX, back.y - pixelY) <= ROUND_TRIP_PX ? [position.lng, position.lat] : null;
}

/** Which place a pixel shows and which places are on screen, on a map that isn't moving. */
export type MapView = GlobeView;

/** The map's view as it is now, for asking about many places at once: worked out directly on the globe, else from MapLibre. */
export function viewOf(map: MlMap): MapView {
  return (
    globeView(map) ?? {
      placeAt: (pixelX, pixelY) => placeAt(map, pixelX, pixelY),
      isOnScreen: (place) => isOnScreen(map, place),
    }
  );
}

/** The longitude's copy nearest the map's centre: the flat map repeats sideways, and shows that copy first. */
export function nearestLng(map: Pick<MlMap, 'getCenter'>, lng: number): number {
  return lng + 360 * Math.round((map.getCenter().lng - lng) / 360);
}

/** Where a place falls on the canvas, in px: the copy of it nearest the middle, on the flat map. */
export function pointOf(map: Pick<MlMap, 'getCenter' | 'project'>, [lng, lat]: Readonly<LngLat>) {
  return map.project([nearestLng(map, lng), lat]);
}

/** Whether a place is on the canvas and on the globe's near side. */
export function isOnScreen(map: MlMap, [lng, lat]: LngLat): boolean {
  const canvas = map.getCanvas();
  const point = pointOf(map, [lng, lat]);
  if (point.x < 0 || point.y < 0 || point.x > canvas.clientWidth || point.y > canvas.clientHeight) return false;
  return isOnNearSide(map, [lng, lat]);
}

/** Whether a place is on the globe's near side (always, on the flat map), wherever it falls on the canvas. */
export function isOnNearSide(map: MlMap, [lng, lat]: LngLat): boolean {
  const point = map.project([lng, lat]);
  const back = map.unproject([point.x, point.y]);
  const lngDrift = Math.abs(((back.lng - lng + 540) % 360) - 180);
  return Math.abs(back.lat - lat) < ROUND_TRIP_DEGREES && lngDrift < ROUND_TRIP_DEGREES;
}

/** Below this zoom the canvas corners miss the globe, so the extent is the whole world. */
const WORLD_BOUNDS_MAX_ZOOM = 2.5;
const MAX_MERCATOR_LAT = 85;
const NOTHING_COVERED: CoveredEdges = { top: 0, right: 0, bottom: 0, left: 0 };
const WORLD_BOUNDS: Bbox = [-180, -MAX_MERCATOR_LAT, 180, MAX_MERCATOR_LAT];

/**
 * The visible extent, from the canvas corners and edge midpoints (getBounds() is world-wide under the globe
 * projection). At very low zoom, or before the canvas has a size, the corners miss the globe: the whole world.
 * @param covered The edges to leave out, in px, as panels cover them.
 */
export function viewBounds(
  map: Pick<MlMap, 'getCanvas' | 'getZoom' | 'unproject'>,
  covered: CoveredEdges = NOTHING_COVERED,
): Bbox {
  const { clientWidth: width, clientHeight: height } = map.getCanvas();
  if (map.getZoom() < WORLD_BOUNDS_MAX_ZOOM || !width || !height) return WORLD_BOUNDS;
  const [left, right] = [covered.left, width - covered.right];
  const [top, bottom] = [covered.top, height - covered.bottom];
  const edgePoints: [number, number][] = [left, right, (left + right) / 2].flatMap((across): [number, number][] => [
    [across, top],
    [across, bottom],
  ]);
  const places = edgePoints.map((point) => map.unproject(point));
  const lngs = places.map((place) => place.lng);
  const lats = places.map((place) => place.lat);
  return [
    Math.min(...lngs),
    Math.max(-MAX_MERCATOR_LAT, Math.min(...lats)),
    Math.max(...lngs),
    Math.min(MAX_MERCATOR_LAT, Math.max(...lats)),
  ];
}

/** Where to look for a drawn cell first, as shares of the canvas's width and height: the middle, then around it. */
const CELL_PROBES = [0.5, 0.25, 0.75].flatMap((shareX) => [0.5, 0.25, 0.75].map((shareY) => [shareX, shareY] as const));

/** Whether a cell of a layer is drawn at any of a few points, which costs far less than listing every cell in view. */
function hasCellAtProbes(map: MlMap, layerId: string): boolean {
  const { clientWidth, clientHeight } = map.getCanvas();
  return CELL_PROBES.some(
    ([shareX, shareY]) =>
      map.queryRenderedFeatures([clientWidth * shareX, clientHeight * shareY], { layers: [layerId] }).length > 0,
  );
}

/**
 * Whether any cell of a layer is drawn in view, asked each time the map settles (so after every hovered cell too): a
 * few points answer for a map full of cells, and only a sparse one has all its cells listed. A whole-canvas query can find nothing under the globe even with
 * cells on screen (past the rim, or on a wide canvas the globe fills), so then look for a cell corner on screen.
 */
export function hasCellInView(map: MlMap, layerId: string): boolean {
  if (hasCellAtProbes(map, layerId)) return true;
  if (map.queryRenderedFeatures({ layers: [layerId] }).length) return true;
  const { source, sourceLayer } = map.getLayer(layerId)!;
  return map.querySourceFeatures(source, sourceLayer ? { sourceLayer } : undefined).some((feature) => {
    const { geometry } = feature;
    if (geometry.type !== 'Polygon') return false;
    return geometry.coordinates.some((ring) => ring.some(([lng = 0, lat = 0]) => isOnScreen(map, [lng, lat])));
  });
}
