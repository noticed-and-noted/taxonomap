/** The richness maps' hexagons as areas GBIF can count records in. */
import { gridDisk, latLngToCell } from 'h3-js';
import { polygonToWkt, type LngLat } from '~/lib/gbif';
import type { HexLevel } from './groupMaps';
import { ringNear } from './hexRing';

const POLE = 90;
const DATE_LINE = 180;

/** A hexagon and the ones that touch it, as WKT. */
export interface HexArea {
  hexagon: string;
  around: string[];
}

/**
 * The outline of a hexagon with a pole inside: its corners from west to east, then along the pole. Its own ring goes
 * round the pole, and as longitudes and latitudes would leave the pole out.
 */
function capRing(corners: readonly LngLat[], pole: number): LngLat[] {
  const eastward = [...corners].sort(([left], [right]) => left - right);
  const [first, last] = [eastward[0]!, eastward.at(-1)!];
  // Where the edge between the last corner and the first crosses the date line.
  const share = (DATE_LINE - last[0]) / (first[0] + 2 * DATE_LINE - last[0]);
  const crossing = last[1] + share * (first[1] - last[1]);
  return [[-DATE_LINE, crossing], ...eastward, [DATE_LINE, crossing], [DATE_LINE, pole], [-DATE_LINE, pole]];
}

function outlineOf(cell: string, lng: number, level: HexLevel): string {
  const pole = [POLE, -POLE].find((lat) => latLngToCell(lat, 0, level) === cell);
  // Around longitude 0, every corner is between -180 and 180. The ring's last corner is its first again.
  return polygonToWkt(pole === undefined ? ringNear(cell, lng) : capRing(ringNear(cell, 0).slice(1), pole));
}

/** The hexagon at a point, and the ones around it. */
export function hexAreaAt([lng, lat]: LngLat, level: HexLevel): HexArea {
  const cell = latLngToCell(lat, lng, level);
  const around = gridDisk(cell, 1).filter((neighbour) => neighbour !== cell);
  return {
    hexagon: outlineOf(cell, lng, level),
    around: around.map((neighbour) => outlineOf(neighbour, lng, level)),
  };
}
