/**
 * Explore's hexagon grid (GBIF's map tiles', see lib/map/occGrid.ts) as plain numbers, for the richness maps.
 * `scripts/richness/grid.py` numbers the hexagons the same way.
 *
 * At each level, columns of flat-topped hexagons go round a Web Mercator world, twice as many as at the level before.
 * Odd columns sit half a hexagon lower than even ones. A hexagon's place counts through its tile, row by row, after all
 * the places of the tiles before it.
 */
import type { LngLat } from '~/lib/gbif';
import type { HexLevel } from './groupMaps';

/** GBIF fits an odd number of columns to a tile, so the 28 asked for (`HEX_PER_TILE`) come as 29. */
const COLUMNS_ACROSS = 29;
const ROWS_PER_COLUMN = Math.sqrt(3) / 2;
/** Columns are one and a half times a hexagon's side apart. */
const SIDE_IN_COLUMNS = 2 / 3;
/** From this level up, each file holds a tile rather than the world. */
const FIRST_TILED_LEVEL = 5;
const TILES_ACROSS = 16;
const TILE_LEVEL = 4;
const TILE_ROWS = 25;
/** Where Web Mercator's square world ends. */
const MOST_LATITUDE = 85.0511287;
/** Where Explore cuts its hexagons off (`MAX_LAT` in occGrid.ts), in Mercator units from the top. */
const CLIP_LATITUDE = 85;
const FULL_TURN = 360;
const HALF_TURN = 180;
const EQUATOR_KM = 40_075;

/** A hexagon's six corners as steps from its centre, in sides across and hexagons down, clockwise from the right. */
const CORNERS = [
  [1, 0],
  [0.5, 0.5],
  [-0.5, 0.5],
  [-1, 0],
  [-0.5, -0.5],
  [0.5, -0.5],
] as const;
/** Steps to the six hexagons that touch one, along the grid's slanting rows. */
const NEIGHBOUR_STEPS = [
  [0, -1],
  [1, -1],
  [1, 0],
  [0, 1],
  [-1, 1],
  [-1, 0],
] as const;

/** A point in Mercator units: 0 to 1 across and down the world. */
export type MercatorPoint = [across: number, down: number];

interface GridSpot {
  column: number;
  row: number;
}

/** A hexagon of a level's grid. */
export interface GridHex {
  level: HexLevel;
  /** Its place among all of the level's hexagons. */
  place: number;
}

/** A rectangle in degrees. `east` is below `west` across the antimeridian. */
export interface GeoBox {
  west: number;
  south: number;
  east: number;
  north: number;
}

const columnsAt = (level: HexLevel) => COLUMNS_ACROSS * 2 ** level;
const downInRows = (level: HexLevel) => columnsAt(level) * ROWS_PER_COLUMN;
/** The rows that cover the world, those cut by its top and bottom included. */
const rowsAt = (level: HexLevel) => Math.floor(downInRows(level)) + 2;
/** How much lower a column sits, in rows. */
const dropOf = (column: number) => (Math.abs(column) % 2) / 2;
const wrap = (column: number, columns: number) => ((column % columns) + columns) % columns;

function tileShape(level: HexLevel): { columns: number; rows: number; across: number } {
  if (level < FIRST_TILED_LEVEL) return { columns: columnsAt(level), rows: rowsAt(level), across: 1 };
  return {
    columns: columnsAt(level) / TILES_ACROSS,
    rows: TILE_ROWS * 2 ** (level - TILE_LEVEL),
    across: TILES_ACROSS,
  };
}

/** A place in Mercator units. */
export function toMercator([lng, lat]: LngLat): MercatorPoint {
  const radians = (lat * Math.PI) / HALF_TURN;
  return [(lng + HALF_TURN) / FULL_TURN, (1 - Math.asinh(Math.tan(radians)) / Math.PI) / 2];
}

function toLngLat([across, down]: MercatorPoint): LngLat {
  const radians = Math.atan(Math.sinh((1 - 2 * down) * Math.PI));
  return [across * FULL_TURN - HALF_TURN, (radians * HALF_TURN) / Math.PI];
}

const [, TOP] = toMercator([0, CLIP_LATITUDE]);

/** How many places a tile has. */
export function tileSize(level: HexLevel): number {
  const { columns, rows } = tileShape(level);
  return columns * rows;
}

/** How many tiles a level has. */
export function tilesOfLevel(level: HexLevel): number {
  const { rows, across } = tileShape(level);
  return across * Math.ceil(rowsAt(level) / rows);
}

/** The tile a place is in. */
export const tileOf = ({ place, level }: GridHex): number => Math.floor(place / tileSize(level));

function placeOf({ column, row }: GridSpot, level: HexLevel): number {
  const { columns, rows, across } = tileShape(level);
  const tile = Math.floor(row / rows) * across + Math.floor(column / columns);
  return tile * tileSize(level) + (row % rows) * columns + (column % columns);
}

function spotOf(hex: GridHex): GridSpot {
  const { columns, rows, across } = tileShape(hex.level);
  const tile = tileOf(hex);
  const within = hex.place % tileSize(hex.level);
  return {
    column: (tile % across) * columns + (within % columns),
    row: Math.floor(tile / across) * rows + Math.floor(within / columns),
  };
}

/** The hexagon that holds a point, or undefined past the grid's ends, about 85° north and south. */
export function hexAt([lng, lat]: LngLat, level: HexLevel): GridHex | undefined {
  if (Math.abs(lat) >= MOST_LATITUDE) return undefined;
  const [worldAcross, worldDown] = toMercator([lng, lat]);
  const across = worldAcross * columnsAt(level);
  const down = worldDown * downInRows(level);
  // The nearest centre is in the column on either side of the point.
  const [nearest] = [Math.floor(across), Math.floor(across) + 1]
    .map((column) => {
      const row = Math.floor(down - dropOf(column) + 0.5);
      const miss = Math.hypot((across - column) * ROWS_PER_COLUMN, row + dropOf(column) - down);
      return { column, row, miss };
    })
    .sort((left, right) => left.miss - right.miss);
  const { column, row } = nearest!;
  return { level, place: placeOf({ column: wrap(column, columnsAt(level)), row }, level) };
}

/** A hexagon's centre and corners in Mercator units, cut off where Explore's are. */
export function outlineOf(hex: GridHex): { centre: MercatorPoint; corners: MercatorPoint[] } {
  const { column, row } = spotOf(hex);
  const across = column / columnsAt(hex.level);
  const down = (row + dropOf(column)) / downInRows(hex.level);
  const cut = (pointDown: number) => Math.min(1 - TOP, Math.max(TOP, pointDown));
  const corners = CORNERS.map(([sides, hexes]): MercatorPoint => [
    across + (sides * SIDE_IN_COLUMNS) / columnsAt(hex.level),
    cut(down + hexes / downInRows(hex.level)),
  ]);
  return { centre: [across, cut(down)], corners };
}

/** A hexagon's centre, lng/lat. */
export function centreOf(hex: GridHex): LngLat {
  return toLngLat(outlineOf(hex).centre);
}

/** The hexagons whose centres are in a rectangle, row by row. */
export function hexesIn({ west, south, east, north }: GeoBox, level: HexLevel): GridHex[] {
  const width = east < west ? east - west + FULL_TURN : Math.min(FULL_TURN, east - west);
  const [left, top] = toMercator([west, Math.min(north, CLIP_LATITUDE)]);
  const [, bottom] = toMercator([west, Math.max(south, -CLIP_LATITUDE)]);
  const firstColumn = Math.ceil(left * columnsAt(level));
  // Short of a whole turn, so that no column comes twice.
  const columns = Math.min(
    columnsAt(level),
    Math.floor((left + width / FULL_TURN) * columnsAt(level)) - firstColumn + 1,
  );
  const firstRow = Math.max(0, Math.floor(top * downInRows(level)) - 1);
  const lastRow = Math.min(rowsAt(level) - 1, Math.ceil(bottom * downInRows(level)));
  const hexes: GridHex[] = [];
  for (let row = firstRow; row <= lastRow; row++) {
    for (let step = 0; step < columns; step++) {
      const column = firstColumn + step;
      const down = (row + dropOf(column)) / downInRows(level);
      if (down < top || down > bottom) continue;
      hexes.push({ level, place: placeOf({ column: wrap(column, columnsAt(level)), row }, level) });
    }
  }
  return hexes;
}

/** Every hexagon of a level, row by row. */
export function hexesOfLevel(level: HexLevel): GridHex[] {
  return hexesIn({ west: -HALF_TURN, south: -CLIP_LATITUDE, east: HALF_TURN, north: CLIP_LATITUDE }, level);
}

/** A hexagon's outline, lng/lat and closed, on the same side of the antimeridian and copy of the world as `lng`. */
export function ringNear(hex: GridHex, lng: number): [number, number][] {
  const { centre, corners } = outlineOf(hex);
  const [centreLng] = toLngLat(centre);
  const turns = Math.round((lng - centreLng) / FULL_TURN) * FULL_TURN;
  const ring = corners.map((corner): [number, number] => {
    const [cornerLng, cornerLat] = toLngLat(corner);
    return [cornerLng + turns, cornerLat];
  });
  return [...ring, ring[0]!];
}

/** The hexagons that touch one: six, or fewer at the grid's ends. */
export function hexesAround(hex: GridHex): GridHex[] {
  const { column, row } = spotOf(hex);
  return NEIGHBOUR_STEPS.map(([stepAcross, stepDown]) => ({
    column: wrap(column + stepAcross, columnsAt(hex.level)),
    row: row + stepDown + (stepAcross + (dropOf(column) - dropOf(column + stepAcross)) * 2) / 2,
  }))
    .filter((spot) => spot.row >= 0 && spot.row < rowsAt(hex.level))
    .map((spot) => ({ level: hex.level, place: placeOf(spot, hex.level) }));
}

/** How wide hexagons are at a latitude, flat side to flat side: Web Mercator's shrink towards the poles. */
export function hexWidthKm(level: HexLevel, lat: number): number {
  return (EQUATOR_KM * Math.cos((lat * Math.PI) / HALF_TURN)) / downInRows(level);
}

/** The tiles a view touches at a level, rising, whether or not they have data. */
export function tilesIn({ west, south, east, north }: GeoBox, level: HexLevel): number[] {
  const { columns, rows, across } = tileShape(level);
  const width = east < west ? east - west + FULL_TURN : east - west;
  const [left, top] = toMercator([west, Math.min(north, CLIP_LATITUDE)]);
  const [, bottom] = toMercator([west, Math.max(south, -CLIP_LATITUDE)]);
  // A hexagon further out each way, as those on the view's edges have their centres outside it.
  const firstColumn = Math.floor((left * columnsAt(level) - 1) / columns);
  const lastColumn = Math.floor(((left + width / FULL_TURN) * columnsAt(level) + 1) / columns);
  const firstRow = Math.max(0, Math.floor((top * downInRows(level) - 1) / rows));
  const lastRow = Math.floor(Math.min(rowsAt(level) - 1, bottom * downInRows(level) + 1) / rows);
  const tiles = new Set<number>();
  for (let row = firstRow; row <= lastRow; row++) {
    for (let column = firstColumn; column <= lastColumn; column++) tiles.add(row * across + wrap(column, across));
  }
  return [...tiles].sort((lower, higher) => lower - higher);
}
