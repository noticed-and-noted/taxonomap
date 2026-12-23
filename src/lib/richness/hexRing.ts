import { cellToBoundary } from 'h3-js';

const FULL_TURN = 360;

/** A hexagon's outline, lng/lat and closed, on the same side of the antimeridian and copy of the world as `lng`. */
export function ringNear(cell: string, lng: number): [number, number][] {
  return cellToBoundary(cell, true).map(([cornerLng, cornerLat]) => [
    cornerLng! + Math.round((lng - cornerLng!) / FULL_TURN) * FULL_TURN,
    cornerLat!,
  ]);
}
