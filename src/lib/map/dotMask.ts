/** Fades the dots outside what GIS mode has selected: the background's colour over all of the map but the selection. */
import type { Map as MlMap } from 'maplibre-gl';
import { wrapRing, type LngLat } from '~/lib/gbif/params';
import { DOT_LAYER } from './dotLayer';
import { MOST_TILE_LAT } from './dotSquare';
import { HDR_LAYER } from './hdr/layerId';
import { POLAR_DOTS } from './polarDots';

export const DOT_MASK = 'dots-mask';
const MASK_OPACITY = 0.6;
const EAST = 180;
const WORLD: LngLat[] = [
  [-EAST, -MOST_TILE_LAT],
  [EAST, -MOST_TILE_LAT],
  [EAST, MOST_TILE_LAT],
  [-EAST, MOST_TILE_LAT],
];
/** How far each hole is drawn in: neighbours that shared an edge would not be cut out cleanly. */
const HOLE_SCALE = 0.995;

const closed = (ring: readonly LngLat[]) => [...ring, ring[0]!].map(([lng, lat]) => [lng, lat]);

/** A ring drawn in a little towards its middle. */
function drawnIn(ring: readonly LngLat[]): LngLat[] {
  const middleOf = (axis: 0 | 1) => ring.reduce((total, corner) => total + corner[axis], 0) / ring.length;
  const [middleLng, middleLat] = [middleOf(0), middleOf(1)];
  return ring.map(([lng, lat]) => [
    middleLng + (lng - middleLng) * HOLE_SCALE,
    middleLat + (lat - middleLat) * HOLE_SCALE,
  ]);
}

/** All of the map but some outlines, each cut in two where it crosses the 180° line. */
function worldBut(outlines: readonly (readonly LngLat[])[]): GeoJSON.Polygon {
  const holes = outlines.flatMap((outline) => wrapRing(drawnIn(outline)));
  return { type: 'Polygon', coordinates: [WORLD, ...holes].map(closed) };
}

/** Takes the mask off a map. */
export function unmaskDots(map: MlMap): void {
  if (!map.getLayer(DOT_MASK)) return;
  map.removeLayer(DOT_MASK);
  map.removeSource(DOT_MASK);
}

/**
 * Fades the dots outside some outlines, or none of them. Does nothing without the dots.
 * @param outlines Open rings; null to fade nothing.
 * @param background What they fade into.
 */
export function maskDots(map: MlMap, outlines: readonly (readonly LngLat[])[] | null, background: string): void {
  unmaskDots(map);
  if (!outlines?.length || !map.getLayer(DOT_LAYER)) return;
  const order = map.getLayersOrder();
  const last = Math.max(...[DOT_LAYER, POLAR_DOTS, HDR_LAYER].map((id) => order.indexOf(id)));
  map.addSource(DOT_MASK, { type: 'geojson', data: worldBut(outlines) });
  map.addLayer(
    {
      id: DOT_MASK,
      type: 'fill',
      source: DOT_MASK,
      paint: { 'fill-color': background, 'fill-opacity': MASK_OPACITY, 'fill-antialias': false },
    },
    order[last + 1],
  );
}
