import { getBaseCellNumber, latLngToCell } from 'h3-js';
import { tileOf, type HexLevel } from './groupMaps';

/** Places looked at along each side of the view to find its base cells, which are over 1,000 km wide. */
const SAMPLES = 16;
const FULL_TURN = 360;

/** A rectangle in degrees. `east` is below `west` across the antimeridian. */
export interface GeoBox {
  west: number;
  south: number;
  east: number;
  north: number;
}

/** The tiles a view touches at a hex size, whether or not they have data. */
export function tilesIn({ west, south, east, north }: GeoBox, level: HexLevel): number[] {
  const width = east < west ? east - west + FULL_TURN : east - west;
  const tiles = new Set<number>();
  for (let row = 0; row <= SAMPLES; row++) {
    for (let column = 0; column <= SAMPLES; column++) {
      const lat = south + ((north - south) * row) / SAMPLES;
      tiles.add(tileOf(getBaseCellNumber(latLngToCell(lat, west + (width * column) / SAMPLES, 0)), level));
    }
  }
  return [...tiles].sort((left, right) => left - right);
}
