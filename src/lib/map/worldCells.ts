/**
 * Where in the world a filter has records, from one zoom-0 tile of about 90 km cells, so the map can skip the finer
 * tiles that hold none (an ocean, a continent a species never reached) without asking GBIF for each.
 */
import { HEX_PER_TILE, tilePosition, type LngLat, type TileId } from './occGrid';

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

/** The world cells holding records, by `row * WORLD_CELLS_ACROSS + column`. */
export type RecordedCells = ReadonlySet<number>;

/**
 * The world cells the hexes of a zoom-0 tile fall in.
 * @param centres The centres of its hexes, less the copies past the antimeridian (`HexTile.homeCentres`).
 */
export function recordedCells(centres: readonly LngLat[]): RecordedCells {
  const cells = new Set<number>();
  for (const centre of centres) {
    const { x, y } = tilePosition(centre, 0);
    const column = Math.floor(x * WORLD_CELLS_ACROSS);
    const row = Math.floor(y * WORLD_CELLS_ACROSS);
    cells.add(row * WORLD_CELLS_ACROSS + column);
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
      if (cells.has(row * WORLD_CELLS_ACROSS + wrapped)) return true;
    }
  }
  return false;
}
