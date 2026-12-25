/** The part of the map in view, as GBIF is asked about it. */
import { polygonToWkt, round, type LngLat } from '~/lib/gbif/params';
import type { GeoBox } from '~/lib/richness/hexGrid';

const FULL_TURN = 360;
/** GBIF reads an outline wider than half the globe as the other half, so a wide view is asked about in parts. */
const WIDEST_PART = 120;
/** About a kilometre, so a nudge of the map asks nothing new. */
const DECIMALS = 2;

/** How many degrees of longitude a box spans. */
const widthOf = ({ west, east }: GeoBox): number => (east < west ? east - west + FULL_TURN : east - west);

/** Whether a box goes all the way round the globe. */
export const isWholeWorld = (box: GeoBox): boolean => widthOf(box) >= FULL_TURN;

/** A box as WKT rectangles, side by side when it is wide. */
export function boxOutlines(box: GeoBox): string[] {
  const parts = Math.ceil(widthOf(box) / WIDEST_PART);
  const width = widthOf(box) / parts;
  const [south, north] = [round(box.south, DECIMALS), round(box.north, DECIMALS)];
  return Array.from({ length: parts }, (_unused, index) => {
    const west = round(box.west + index * width, DECIMALS);
    const east = round(box.west + (index + 1) * width, DECIMALS);
    const corners: LngLat[] = [
      [west, south],
      [east, south],
      [east, north],
      [west, north],
    ];
    return polygonToWkt(corners, DECIMALS);
  });
}
