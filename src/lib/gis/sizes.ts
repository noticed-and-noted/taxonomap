/** How much ground hexagons cover. */
import { ringAreaKm2 } from '~/lib/map/ringArea';
import { centreOf, ringNear, type GridHex } from '~/lib/richness/hexGrid';

/** The ground some hexagons cover between them, in km². */
export function sizeOfHexes(hexes: readonly GridHex[]): number {
  return hexes.reduce((total, hex) => total + ringAreaKm2(ringNear(hex, centreOf(hex)[0])), 0);
}
