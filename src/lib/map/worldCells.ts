/**
 * Where in the world a filter has records, from one zoom-0 tile of about 90 km cells, so the map can skip the finer
 * tiles that hold none (an ocean, a continent a species never reached) without asking GBIF for each.
 */
import type { VectorTile } from '@mapbox/vector-tile';
import { HEX_PER_TILE, homeOffset, type TileId } from './occGrid';

/** The world tile's cells across the world: as many as Spread's level-4 grid, about 90 km at the equator. */
export const WORLD_CELLS_ACROSS = HEX_PER_TILE * 2 ** 4;

/**
 * Cells around each recorded one that may still hold its records: the tile snaps each record to a corner of its
 * 512 px pixel (under a cell's width), a hex reaches past its centre's cell, and a finer tile's padding reaches a
 * little past the tile.
 */
const MARGIN_CELLS = 2;

/** Below this level a tile spans hundreds of world cells and there are few tiles to skip, so all are asked for. */
export const WORLD_CHECK_MIN_LEVEL = 4;

/** The world cells, 1 for each holding records, by `row * WORLD_CELLS_ACROSS + column`. */
export type RecordedCells = Uint8Array<ArrayBuffer>;

/**
 * The world cells the hexes of a zoom-0 tile fall in, read straight from the tile: a common filter's holds a hundred
 * thousand or more, and decoding each as a hex kept the worker from the tiles in view for a second or two.
 * @param tile The decoded tile; its copies of cells past the antimeridian are left out.
 */
export function recordedCells(tile: VectorTile): RecordedCells {
  const cells = new Uint8Array(WORLD_CELLS_ACROSS ** 2);
  for (const layer of Object.values(tile.layers)) {
    // In units of a world cell, a hex's offset is the cell its centre is in.
    const cellUnits = layer.extent / WORLD_CELLS_ACROSS;
    for (let index = 0; index < layer.length; index++) {
      const ring = layer.feature(index).loadGeometry()[0];
      if (!ring) continue;
      const [column, row] = homeOffset(ring, cellUnits);
      const isInWorld = Math.min(column, row) >= 0 && Math.max(column, row) < WORLD_CELLS_ACROSS;
      if (isInWorld) cells[row * WORLD_CELLS_ACROSS + column] = 1;
    }
  }
  return cells;
}

/** Whether a tile at `level` may hold records: some recorded world cell lies on it or within the margin. */
export function mayHoldRecords(cells: RecordedCells, level: number, tile: TileId): boolean {
  if (level < WORLD_CHECK_MIN_LEVEL) return true;
  const cellsPerTile = WORLD_CELLS_ACROSS / 2 ** level;
  const firstColumn = Math.floor(tile.x * cellsPerTile) - MARGIN_CELLS;
  const lastColumn = Math.floor((tile.x + 1) * cellsPerTile) + MARGIN_CELLS;
  const firstRow = Math.max(0, Math.floor(tile.y * cellsPerTile) - MARGIN_CELLS);
  const lastRow = Math.min(WORLD_CELLS_ACROSS - 1, Math.floor((tile.y + 1) * cellsPerTile) + MARGIN_CELLS);
  for (let row = firstRow; row <= lastRow; row++) {
    for (let column = firstColumn; column <= lastColumn; column++) {
      const wrapped = ((column % WORLD_CELLS_ACROSS) + WORLD_CELLS_ACROSS) % WORLD_CELLS_ACROSS;
      if (cells[row * WORLD_CELLS_ACROSS + wrapped]) return true;
    }
  }
  return false;
}
