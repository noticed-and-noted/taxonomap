/** Where a filter has records, from its world tile: which finer tiles may hold some. */
import { VectorTile } from '@mapbox/vector-tile';
import { PbfReader } from 'pbf';
import { mayHoldRecords, recordedCells, WORLD_CELLS_ACROSS } from '~/lib/map/worldCells';
import { hexAt, mvt, TILE_EXTENT } from './helpers/tiles';

const CELL_UNITS = TILE_EXTENT / WORLD_CELLS_ACROSS;

/** The recorded cells of a world tile with a hex centred on each of these places, in tile units. */
function cellsOf(centres: [number, number][]) {
  const hexes = centres.map(([centreX, centreY]) => ({ ring: hexAt(centreX, centreY, CELL_UNITS / 2), total: 2 }));
  return recordedCells(new VectorTile(new PbfReader(mvt(hexes))));
}

describe('world cells', () => {
  it('lets through the tiles on or beside a recorded cell, across the antimeridian too, and no others', () => {
    // By 180° just north of the equator, and a copy of the same cell past the tile's west edge.
    const cells = cellsOf([
      [TILE_EXTENT - 5, 2040],
      [-5, 2040],
    ]);
    expect(cells.reduce((sum, cell) => sum + cell, 0)).toBe(1);
    expect(mayHoldRecords(cells, 4, { x: 15, y: 7 })).toBe(true);
    // Two cells east, past 180°: the margin wraps.
    expect(mayHoldRecords(cells, 8, { x: 0, y: 127 })).toBe(true);
    expect(mayHoldRecords(cells, 8, { x: 40, y: 127 })).toBe(false);
  });

  it('passes over a feature with no outline', () => {
    const feature = () => ({ loadGeometry: () => [] });
    const tile = { layers: { occurrence: { extent: TILE_EXTENT, length: 1, feature } } } as unknown as VectorTile;
    expect(recordedCells(tile).includes(1)).toBe(false);
  });

  it('asks for every tile at coarse levels, where there is little to skip', () => {
    expect(mayHoldRecords(cellsOf([]), 3, { x: 0, y: 0 })).toBe(true);
  });
});
