/** The richness maps' hexagons as areas GBIF can count records in. */
import { cellToLatLng, gridDisk, latLngToCell } from 'h3-js';
import { polygonToWkt, type LngLat } from '~/lib/gbif';
import type { HexLevel } from './groupMaps';
import { ringNear } from './hexRing';

const POLE = 90;
const DATE_LINE = 180;

/** A hexagon and the ones that touch it, as WKT. One over a pole is in two halves. */
export interface HexArea {
  hexagon: string[];
  around: string[];
}

/** Where the edge between two corners crosses a meridian that lies between them. */
function crossingAt(meridian: number, [fromLng, fromLat]: LngLat, [toLng, toLat]: LngLat): LngLat {
  return [meridian, fromLat + ((meridian - fromLng) / (toLng - fromLng)) * (toLat - fromLat)];
}

/**
 * The two halves of a hexagon with a pole inside, west and east of longitude 0: its corners from west to east, then
 * along the pole. Its own ring goes round the pole, and as longitudes and latitudes would leave the pole out. In one
 * piece, or as one multipolygon, GBIF refuses it.
 */
function capHalves(corners: readonly LngLat[], pole: number): string[] {
  const eastward = [...corners].sort(([left], [right]) => left - right);
  const west = eastward.filter(([lng]) => lng < 0);
  const east = eastward.filter(([lng]) => lng >= 0);
  const [, middleLat] = crossingAt(0, west.at(-1)!, east[0]!);
  const [firstLng, firstLat] = west[0]!;
  const [, dateLineLat] = crossingAt(DATE_LINE, east.at(-1)!, [firstLng + 2 * DATE_LINE, firstLat]);
  return [
    polygonToWkt([[-DATE_LINE, dateLineLat], ...west, [0, middleLat], [0, pole], [-DATE_LINE, pole]]),
    polygonToWkt([[0, middleLat], ...east, [DATE_LINE, dateLineLat], [DATE_LINE, pole], [0, pole]]),
  ];
}

function outlinesOf(cell: string, level: HexLevel): string[] {
  const pole = [POLE, -POLE].find((lat) => latLngToCell(lat, 0, level) === cell);
  // Around longitude 0, every corner is between -180 and 180. The ring's last corner is its first again.
  if (pole !== undefined) return capHalves(ringNear(cell, 0).slice(1), pole);
  // Around its own middle, as beside a pole its neighbour's can be half a turn away.
  const [, middleLng] = cellToLatLng(cell);
  return [polygonToWkt(ringNear(cell, middleLng))];
}

/** The hexagon at a point, and the ones around it. */
export function hexAreaAt([lng, lat]: LngLat, level: HexLevel): HexArea {
  const cell = latLngToCell(lat, lng, level);
  const around = gridDisk(cell, 1).filter((neighbour) => neighbour !== cell);
  return {
    hexagon: outlinesOf(cell, level),
    around: around.flatMap((neighbour) => outlinesOf(neighbour, level)),
  };
}
