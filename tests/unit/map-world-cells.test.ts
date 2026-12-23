/** Where a filter has records, from its world tile: which finer tiles may hold some. */
import { mayHoldRecords, recordedCells } from '~/lib/map/worldCells';

describe('world cells', () => {
  it('lets through the tiles on or beside a recorded cell, across the antimeridian too, and no others', () => {
    const cells = recordedCells([[179.9, 1]]);
    expect(mayHoldRecords(cells, 4, { x: 15, y: 7 })).toBe(true);
    // Two cells east, past 180°: the margin wraps.
    expect(mayHoldRecords(cells, 8, { x: 0, y: 127 })).toBe(true);
    expect(mayHoldRecords(cells, 8, { x: 40, y: 127 })).toBe(false);
    expect(mayHoldRecords(cells, 4, { x: 8, y: 5 })).toBe(false);
  });

  it('asks for every tile at coarse levels, where there is little to skip', () => {
    expect(mayHoldRecords(recordedCells([]), 3, { x: 0, y: 0 })).toBe(true);
  });
});
