/** The cells around a picked map cell, worked out from its outline. */
import { polygonToWkt, type LngLat } from '~/lib/gbif';

const HEXAGON_CORNERS = 6;
/** Web Mercator stops here, and so do the map's cells. */
const MOST_LATITUDE = 85;
const QUARTER_TURN = Math.PI / 4;
const DEGREES_PER_RADIAN = 180 / Math.PI;

/** A latitude's height on the map, where every cell of a grid is the same shape. */
const mapHeight = (lat: number) => Math.log(Math.tan(QUARTER_TURN + lat / DEGREES_PER_RADIAN / 2));
const latitudeAt = (height: number) => (2 * Math.atan(Math.exp(height)) - 2 * QUARTER_TURN) * DEGREES_PER_RADIAN;

/**
 * The outlines of the six cells that touch a hexagon, as WKT.
 * @param ring The cell's outline, closed. A cell cut off at a pole, which is no longer a hexagon, has none.
 */
export function neighbouringCells(ring: readonly LngLat[]): string[] {
  const corners = ring.slice(0, -1).map(([lng, lat]) => [lng, mapHeight(lat)] as const);
  if (corners.length !== HEXAGON_CORNERS) return [];
  const middle = (axis: 0 | 1) => corners.reduce((total, corner) => total + corner[axis], 0) / HEXAGON_CORNERS;
  const [middleX, middleY] = [middle(0), middle(1)];
  return corners.flatMap(([cornerX, cornerY], index) => {
    // The neighbour across an edge is as far past it as the cell's own middle is before it.
    const [nextX, nextY] = corners[(index + 1) % HEXAGON_CORNERS]!;
    const [shiftX, shiftY] = [cornerX + nextX - 2 * middleX, cornerY + nextY - 2 * middleY];
    const outline = corners.map(([lng, height]): LngLat => [lng + shiftX, latitudeAt(height + shiftY)]);
    return outline.some(([, lat]) => Math.abs(lat) > MOST_LATITUDE) ? [] : [polygonToWkt(outline)];
  });
}
