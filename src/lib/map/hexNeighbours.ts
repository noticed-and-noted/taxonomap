/**
 * The six cells around a map hex. GBIF draws its hexes on Web Mercator tiles, so in Mercator space each neighbour
 * is the hex itself moved across one of its edges, by twice the distance from its centre to that edge's middle.
 */
import type { LngLat } from './occGrid';

/** Corners of a whole hexagon; a ring clipped at the map's edge has others and gets no neighbours. */
const HEX_CORNERS = 6;
/** Web Mercator's latitude limit: a neighbour reaching past it isn't drawn on the map. */
const MAX_MERCATOR_LAT = 85.0511;
const DEGREES = 180 / Math.PI;

/** A point in Web Mercator, scaled so x is longitude in degrees. */
type MercatorPoint = [number, number];

/** Longitude and latitude to Mercator. */
function project([lng, lat]: LngLat): MercatorPoint {
  return [lng, Math.log(Math.tan(Math.PI / 4 + lat / (2 * DEGREES))) * DEGREES];
}

/** Mercator back to longitude and latitude. */
function unproject([mercatorX, mercatorY]: MercatorPoint): LngLat {
  return [mercatorX, (2 * Math.atan(Math.exp(mercatorY / DEGREES)) - Math.PI / 2) * DEGREES];
}

/** The ring's corners, without the closing repeat of the first. */
function corners(ring: readonly LngLat[]): LngLat[] {
  const first = ring[0];
  const last = ring[ring.length - 1];
  const isClosed = !!first && !!last && ring.length > 1 && first[0] === last[0] && first[1] === last[1];
  return isClosed ? ring.slice(0, -1) : [...ring];
}

/** The hex moved by an offset in Mercator, or null when part of it would leave the map. */
function shifted(points: readonly MercatorPoint[], [offsetX, offsetY]: MercatorPoint): LngLat[] | null {
  const ring = points.map(([pointX, pointY]) => unproject([pointX + offsetX, pointY + offsetY]));
  return ring.every(([, lat]) => Math.abs(lat) <= MAX_MERCATOR_LAT) ? ring : null;
}

/**
 * The rings of the hexes sharing an edge with this one, one per edge that has a neighbour on the map. A ring that
 * isn't a whole hexagon (clipped at the map's top or bottom) has none.
 */
export function hexNeighbours(ring: readonly LngLat[]): LngLat[][] {
  const hexCorners = corners(ring);
  if (hexCorners.length !== HEX_CORNERS) return [];
  const points = hexCorners.map(project);
  const centreX = points.reduce((sum, [pointX]) => sum + pointX, 0) / HEX_CORNERS;
  const centreY = points.reduce((sum, [, pointY]) => sum + pointY, 0) / HEX_CORNERS;

  return points.flatMap(([startX, startY], index) => {
    const [endX, endY] = points[(index + 1) % HEX_CORNERS]!;
    const offset: MercatorPoint = [startX + endX - 2 * centreX, startY + endY - 2 * centreY];
    const neighbour = shifted(points, offset);
    return neighbour ? [neighbour] : [];
  });
}

/** Kilometres in a degree of latitude. */
const KM_PER_DEGREE = 111.32;
/** A hex's centre in Mercator. */
function mercatorCentre(ring: readonly LngLat[]): MercatorPoint {
  const points = corners(ring).map(project);
  const centreX = points.reduce((sum, [pointX]) => sum + pointX, 0) / points.length;
  const centreY = points.reduce((sum, [, pointY]) => sum + pointY, 0) / points.length;
  return [centreX, centreY];
}

/**
 * The hexes within some steps of this one, nearest ring first: 6, then 12 more, then 18 more. A hex reached from
 * two sides can land a hair apart, so one whose centre is within half a hex of another's is the same hex.
 * @param rings Steps out from the hex, 1 for its six neighbours.
 */
export function hexRings(ring: readonly LngLat[], rings: number): (readonly LngLat[])[] {
  const heights = corners(ring).map((corner) => project(corner)[1]);
  const sameHexDistance = (Math.max(...heights) - Math.min(...heights)) / 2;
  const seen: MercatorPoint[] = [mercatorCentre(ring)];
  const isNew = (cell: readonly LngLat[]) => {
    const [centreX, centreY] = mercatorCentre(cell);
    if (seen.some(([seenX, seenY]) => Math.hypot(centreX - seenX, centreY - seenY) < sameHexDistance)) return false;
    seen.push([centreX, centreY]);
    return true;
  };
  const found: (readonly LngLat[])[] = [];
  let edge: (readonly LngLat[])[] = [ring];
  for (let step = 0; step < rings; step += 1) {
    edge = edge.flatMap(hexNeighbours).filter(isNew);
    found.push(...edge);
  }
  return found;
}

/** A hex's height, north to south, in kilometres. */
export function hexHeightKm(ring: readonly LngLat[]): number {
  const lats = ring.map(([, lat]) => lat);
  return (Math.max(...lats) - Math.min(...lats)) * KM_PER_DEGREE;
}
