/** The richness maps' hexagons as areas GBIF can count records in. */
import { polygonToWkt, type LngLat } from '~/lib/gbif';
import type { HexLevel } from './groupMaps';
import { hexAt, hexesAround, ringNear, type GridHex } from './hexGrid';

/** A hexagon and the ones that touch it, as WKT. */
export interface HexArea {
  hexagon: string;
  around: string[];
}

/** The hexagon at a point, and the ones around it; undefined past the grid's ends. */
export function hexAreaAt([lng, lat]: LngLat, level: HexLevel): HexArea | undefined {
  const hex = hexAt([lng, lat], level);
  const outline = (other: GridHex) => polygonToWkt(ringNear(other, lng));
  return hex && { hexagon: outline(hex), around: hexesAround(hex).map(outline) };
}
