/** What the panel's figures are about, and which hexagons that takes in. */
import type { AreaShape, DrawnShape, LineShape } from '~/lib/areas/model';
import { contains, cornersOf } from '~/lib/areas/model';
import type { LngLat } from '~/lib/gbif/params';
import { HEX_LEVELS, type HexLevel } from '~/lib/richness/groupMaps';
import { centreOf, hexAt, hexesIn, toMercator, type GeoBox, type GridHex } from '~/lib/richness/hexGrid';

/** The most hexagons counted for a selection, so its ratings load and add up quickly. */
const MOST_COUNTED = 1000;
const [COARSEST] = HEX_LEVELS;
const FINEST = HEX_LEVELS.at(-1)!;
/** Hexagons across the world at a level, near enough to step along a line without passing over one. */
const COLUMNS_ACROSS = 29;
const STEPS_PER_HEX = 8;

/** The hexagons a selection takes in at one level. */
export interface CountedHexes {
  level: HexLevel;
  hexes: GridHex[];
  /** The area is too small to hold a hexagon's centre, so the one around it stands in for it. */
  isAround: boolean;
}

/** The rectangle round some places. */
export function boxOf(places: readonly LngLat[]): GeoBox {
  const lngs = places.map(([lng]) => lng);
  const lats = places.map(([, lat]) => lat);
  return { west: Math.min(...lngs), south: Math.min(...lats), east: Math.max(...lngs), north: Math.max(...lats) };
}

/** The middle of an area: a circle's centre, or the average of its corners, moved to one when that falls outside. */
export function middleOf(shape: DrawnShape): LngLat {
  if (shape.kind === 'circle') return shape.centre;
  const total = shape.corners.reduce<LngLat>(([lng, lat], corner) => [lng + corner[0], lat + corner[1]], [0, 0]);
  const middle: LngLat = [total[0] / shape.corners.length, total[1] / shape.corners.length];
  return shape.kind === 'line' || contains(shape.corners, middle) ? middle : shape.corners[0]!;
}

/** The hexagon that stands in for a place too small to hold one; none past the grid's ends. */
export function hexAround(place: LngLat, level: HexLevel = FINEST): CountedHexes {
  const around = hexAt(place, level);
  return { level, hexes: around ? [around] : [], isAround: true };
}

/** The hexagons whose centres are in an area; or, for one too small to hold any, the hexagon around its middle. */
function hexesInArea(shape: AreaShape, level: HexLevel): CountedHexes {
  const corners = cornersOf(shape);
  const hexes = hexesIn(boxOf(corners), level).filter((hex) => contains(corners, centreOf(hex)));
  if (hexes.length) return { level, hexes, isAround: false };
  return hexAround(middleOf(shape), level);
}

/** The hexagons a line goes through, in the order it meets them. */
function hexesAlong({ corners }: LineShape, level: HexLevel): GridHex[] {
  const met = new Map<number, GridHex>();
  corners.forEach((end, index) => {
    const start = corners[Math.max(0, index - 1)]!;
    const [from, to] = [toMercator(start), toMercator(end)];
    const width = Math.hypot(to[0] - from[0], to[1] - from[1]);
    const steps = Math.max(1, Math.ceil(width * COLUMNS_ACROSS * 2 ** level * STEPS_PER_HEX));
    for (let step = 0; step <= steps; step++) {
      const share = step / steps;
      const hex = hexAt([start[0] + (end[0] - start[0]) * share, start[1] + (end[1] - start[1]) * share], level);
      if (hex) met.set(hex.place, hex);
    }
  });
  return [...met.values()];
}

/** The hexagons a drawn area or line takes in at a level. */
export function hexesOf(shape: DrawnShape, level: HexLevel): CountedHexes {
  if (shape.kind === 'line') return { level, hexes: hexesAlong(shape, level), isAround: false };
  return hexesInArea(shape, level);
}

/** About how many hexagons of a level an area's box holds. */
function countIn(shape: DrawnShape, level: HexLevel): number {
  const { west, south, east, north } = boxOf(cornersOf(shape));
  const [left, top] = toMercator([west, north]);
  const [right, bottom] = toMercator([east, south]);
  const columns = COLUMNS_ACROSS * 2 ** level;
  return (right - left) * columns * (bottom - top) * columns * (Math.sqrt(3) / 2);
}

/** The finest level at which an area holds few enough hexagons to count. */
export function levelFor(shape: DrawnShape): HexLevel {
  if (shape.kind === 'line') return FINEST;
  return HEX_LEVELS.findLast((level) => countIn(shape, level) <= MOST_COUNTED) ?? COARSEST;
}

/**
 * Some hexagons as the ones of another level: those whose centres they hold, and those that hold theirs.
 * @param box Where to look, so that a few hexagons don't mean going over the whole grid.
 */
export function hexesAtLevel(picked: readonly GridHex[], level: HexLevel, box: GeoBox): Set<number> {
  const wanted = new Set(picked.map((hex) => `${hex.level} ${hex.place}`));
  const levels = new Set(picked.map((hex) => hex.level));
  const isHeld = (hex: GridHex) =>
    [...levels].some((pickedLevel) => wanted.has(`${pickedLevel} ${hexAt(centreOf(hex), pickedLevel)?.place}`));
  const holding = picked.map((hex) => hexAt(centreOf(hex), level)!.place);
  return new Set([
    ...holding,
    ...hexesIn(box, level)
      .filter(isHeld)
      .map(({ place }) => place),
  ]);
}
