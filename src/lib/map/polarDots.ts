/**
 * The dots nearer a pole than map tiles go. There are so few that all are drawn at every zoom, each a place of its own,
 * from one small file (`scripts/dots/poles.py`). The flat map ends before them.
 */
import type { Map as MlMap } from 'maplibre-gl';
import { createCircleLayer, type Circle, type CircleLayer } from './circleLayer';
import { DOT_LAYER, PICKED_RADIUS_PX, PICKED_STROKE_PX, SHARED_RADIUS_PX, type MapDot } from './dotLayer';
import { dotStyle } from './dotScale';
import { FINEST_DOT_ZOOM, type PolarDot } from './dotTiles';
import { parseHexColour } from './hexValueLayer';
import { isPolar, MOST_TILE_LAT } from './dotSquare';

export const POLAR_DOTS = 'dots-polar';
/** How far outside the polar cap a pointer may be and still be in reach of a dot at its edge. */
const EDGE_DEGREES = 1;

/** How the dots near the poles are drawn. */
export interface PolarLook {
  /** The zoom of the tiles the other dots are from, which sets what the colours stand for. */
  tileZoom: number;
  /** The set's share of all the records. */
  share: number;
  /** The dot picked for the panel, if any. */
  picked: readonly [lng: number, lat: number, ...unknown[]] | null;
  /** Whether the HDR mode draws them instead, all but the ring. */
  isHidden?: boolean;
}

const layers = new WeakMap<MlMap, CircleLayer>();

function ringAround([lng, lat]: readonly [lng: number, lat: number, ...unknown[]]): Circle {
  const accent = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim();
  const radius = PICKED_RADIUS_PX + PICKED_STROKE_PX;
  return { lng, lat, radius, hole: PICKED_RADIUS_PX, colour: parseHexColour(accent), opacity: 1 };
}

/** Draws the dots near the poles over the others, or draws them again in a new look. Waits for the others' layer. */
export function drawPolarDots(
  map: MlMap,
  dots: readonly PolarDot[],
  { tileZoom, share, picked, isHidden }: PolarLook,
): void {
  if (!map.getLayer(DOT_LAYER)) return;
  const layer = layers.get(map) ?? createCircleLayer(POLAR_DOTS);
  layers.set(map, layer);
  if (!map.getLayer(POLAR_DOTS)) {
    const order = map.getLayersOrder();
    map.addLayer(layer, order[order.indexOf(DOT_LAYER) + 1]);
  }
  const styleOf = dotStyle(tileZoom, share);
  const circles = (isHidden ? [] : dots).map(([lng, lat, records]): Circle => {
    const { colour, opacity } = styleOf(records);
    return { lng, lat, radius: SHARED_RADIUS_PX, colour: parseHexColour(colour), opacity };
  });
  layer.setCircles(picked && isPolar(picked[1]) ? [...circles, ringAround(picked)] : circles);
}

/** Takes the dots near the poles off a map. */
export function removePolarDots(map: MlMap): void {
  if (map.getLayer(POLAR_DOTS)) map.removeLayer(POLAR_DOTS);
}

/** The busiest dot near a pole within reach of a point on the screen, in px. */
export function polarDotAt(
  map: MlMap,
  dots: readonly PolarDot[],
  point: { x: number; y: number },
  reach: number,
): MapDot | null {
  if (!map.getLayer(POLAR_DOTS)) return null;
  // Only the pole in view: the other's dots are behind the globe.
  const { lat: pointedLat } = map.unproject([point.x, point.y]);
  if (Math.abs(pointedLat) < MOST_TILE_LAT - EDGE_DEGREES) return null;
  const isInReach = ([lng, lat]: PolarDot) => {
    if (Math.sign(lat) !== Math.sign(pointedLat)) return false;
    const drawn = map.project([lng, lat]);
    return Math.hypot(drawn.x - point.x, drawn.y - point.y) <= reach;
  };
  // They come in order of their records.
  const found = dots.findLast(isInReach);
  if (!found) return null;
  const [lng, lat, records] = found;
  return { records, isPlace: true, point: [lng, lat, FINEST_DOT_ZOOM] };
}
