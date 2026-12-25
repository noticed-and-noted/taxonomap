/**
 * Camera flights for the map's one-shot requests ($flyTo, the record fit): to a point, or to fit a box clear of
 * the floating chrome, keeping the size a box fits at when the flight lands somewhere else.
 */
import type { Map as MlMap } from 'maplibre-gl';
import { prefersReducedMotion } from '~/stores/reading';
import type { FlyRequest } from '~/stores/map-messages';
import { isMapFlat } from '~/stores/map-shape';
import { coveredEdges, sheetCover } from './chrome';
import { zoomDrop } from './occGrid';
import { pointOf } from './screen';

/** Breathing room between a fitted area and the map's edges, in px. */
const FIT_PADDING = 60;
/** The most of the clear band's height that padding takes on each side, so a short one over a phone's sheet keeps most of it. */
const MAX_PADDING_SHARE = 1 / 6;
const FIT_MAX_ZOOM = 9;
const FIT_DURATION_MS = 1200;
const FLIGHT_DURATION_MS = 1400;
const EASE_DURATION_MS = 600;
/** MapLibre's world is this many px wide at zoom 0. */
const TILE_SIZE_PX = 512;
/**
 * The most a point is moved off the globe's centre to clear the chrome, as a share of the globe's radius: zoomed
 * out, the chrome can be wider than the globe, and a full offset would put the point on its rim or past it.
 */
const MAX_OFFSET_SHARE = 0.5;
const DEGREE = Math.PI / 180;
/** Rounds of settling a centre's latitude against the globe's scale there: 10 bring it within 0.1 px. */
const SETTLE_ROUNDS = 12;
/** Web Mercator's furthest latitude, near enough: the map's centre can go no further. */
const MAX_CENTRE_LAT = 85;

type BoundsRequest = Extract<FlyRequest, { kind: 'bounds' }>;
type PointRequest = Extract<FlyRequest, { kind: 'point' }>;

/** Fly to a point, or fit a box, with the map's covered edges allowed for. */
export function flyMap(map: MlMap, request: FlyRequest): void {
  if (request.kind === 'bounds') flyToBounds(map, request);
  else flyToPoint(map, request);
}

/** Fly to a point, centred in the part of the map the chrome leaves clear. */
function flyToPoint(map: MlMap, request: PointRequest): void {
  map.flyTo({
    center: [request.lng, request.lat],
    zoom: request.zoom,
    offset: clearCentreOffset(map, request.zoom),
    duration: prefersReducedMotion() ? 0 : FLIGHT_DURATION_MS,
    essential: false,
  });
}

/** Eases the map until a place is so many pixels right of and below its middle, such as clear of a panel. */
export function easeClear(map: MlMap, place: readonly [number, number], offset: [number, number]): void {
  map.easeTo({ center: [...place], offset, duration: prefersReducedMotion() ? 0 : EASE_DURATION_MS });
}

/**
 * Glide to a point, centred in the band of map a phone's header and sheet leave clear, wherever it was. It keeps the map's zoom, so
 * details pinned to a cell stay open, unless the globe is too small at that zoom to reach the band: then it zooms in
 * just enough. It works out the centre itself rather than passing an offset, which the globe applies at the scale of
 * the latitude it starts from, overshooting far from the equator.
 */
export function easeToPoint(map: MlMap, lng: number, lat: number): void {
  // The sheet's full cover, not the capped share flights allow for: the point goes in the middle of what is left.
  const downPx = (coveredEdges(map).top - sheetCover()) / 2;
  const isFlat = isMapFlat();
  const zoom = isFlat ? map.getZoom() : Math.max(map.getZoom(), zoomReaching(downPx));
  const centreLat = isFlat ? flatCentreLatPlacing(map, [lng, lat], downPx) : centreLatPlacing(lat, downPx, zoom);
  map.easeTo({
    center: [lng, centreLat],
    ...(zoom > map.getZoom() && { zoom }),
    duration: prefersReducedMotion() ? 0 : EASE_DURATION_MS,
    essential: false,
  });
}

/** The centre latitude that puts a point a distance below the flat map's centre on screen (above, if negative). */
function flatCentreLatPlacing(map: MlMap, place: [number, number], downPx: number): number {
  const point = pointOf(map, place);
  return map.unproject([point.x, point.y - downPx]).lat;
}

/**
 * The centre latitude that puts a point a distance below the globe's centre on screen (above, if negative). The
 * globe draws at its centre's scale, so its radius depends on the answer: a few rounds settle it.
 */
export function centreLatPlacing(lat: number, downPx: number, zoom: number): number {
  let centreLat = lat;
  for (let round = 0; round < SETTLE_ROUNDS; round++) {
    const radius = globeRadiusPx(zoom) / Math.cos(centreLat * DEGREE);
    const angle = Math.asin(Math.max(-1, Math.min(1, downPx / radius)));
    centreLat = Math.max(-MAX_CENTRE_LAT, Math.min(MAX_CENTRE_LAT, lat + angle / DEGREE));
  }
  return centreLat;
}

/** The least zoom at which an offset stays within its allowed share of the globe's radius. */
function zoomReaching(offsetPx: number): number {
  const neededRadius = Math.abs(offsetPx) / MAX_OFFSET_SHARE;
  return Math.log2((neededRadius * 2 * Math.PI) / TILE_SIZE_PX);
}

/** How far the clear part's middle sits from the map's, held near the globe's centre at that zoom on the globe. */
function clearCentreOffset(map: MlMap, zoom: number): [number, number] {
  const covered = coveredEdges(map);
  const maxOffset = isMapFlat() ? Infinity : MAX_OFFSET_SHARE * globeRadiusPx(zoom);
  const clamp = (px: number) => Math.max(-maxOffset, Math.min(maxOffset, px));
  // An offset, not camera padding: MapLibre keeps padding after the move.
  return [clamp((covered.left - covered.right) / 2), clamp((covered.top - covered.bottom) / 2)];
}

/** The globe's radius on screen at a zoom, in px: the world's width there wrapped round a circle. */
function globeRadiusPx(zoom: number): number {
  return (TILE_SIZE_PX * 2 ** zoom) / (2 * Math.PI);
}

/** Fit a box clear of the floating chrome, or fly to a chosen centre at the zoom that fits it. */
export function flyToBounds(map: MlMap, request: BoundsRequest): void {
  const covered = coveredEdges(map);
  const [west, south, east, north] = request.bbox;
  const bounds: [[number, number], [number, number]] = [
    [west, south],
    [east, north],
  ];
  const clearHeight = map.getContainer().getBoundingClientRect().height - covered.top - covered.bottom;
  const verticalPadding = Math.min(FIT_PADDING, Math.max(0, clearHeight * MAX_PADDING_SHARE));
  const fit = {
    padding: {
      top: covered.top + verticalPadding,
      bottom: covered.bottom + verticalPadding,
      left: covered.left + FIT_PADDING,
      right: covered.right + FIT_PADDING,
    },
    maxZoom: request.maxZoom ?? FIT_MAX_ZOOM,
  };
  if (!request.centre) {
    map.fitBounds(bounds, { ...fit, duration: prefersReducedMotion() ? 0 : FIT_DURATION_MS });
    return;
  }
  const camera = map.cameraForBounds(bounds, fit);
  const [lng, lat] = request.centre;
  if (!camera?.center || camera.zoom === undefined) {
    flyToPoint(map, { kind: 'point', lng, lat, zoom: map.getZoom() });
    return;
  }
  // The globe draws at its centre's scale: keep the size that fits the box, wherever the centre is. The flat map draws
  // the box the same size from any centre.
  const boxLat = Array.isArray(camera.center) ? camera.center[1] : camera.center.lat;
  const rescale = isMapFlat() ? 0 : zoomDrop(boxLat) - zoomDrop(lat);
  // Below the least zoom MapLibre's globe flights near a pole can stall or land elsewhere.
  const zoom = Math.max(map.getMinZoom(), camera.zoom + rescale);
  flyToPoint(map, { kind: 'point', lng, lat, zoom });
}
