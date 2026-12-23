/** Where a filter has records, from its world tile: which finer tiles may hold some. */
import type { Hex } from '~/lib/map/occGrid';
import { mayHoldRecords, recordedCells } from '~/lib/map/worldCells';

/** A small world cell centred on a point. */
function cellAt([lng, lat]: [number, number], home = true): Hex {
  const ring = [
    [lng - 0.1, lat - 0.1],
    [lng + 0.1, lat - 0.1],
    [lng + 0.1, lat + 0.1],
    [lng - 0.1, lat + 0.1],
    [lng - 0.1, lat - 0.1],
  ];
  return {
    type: 'Feature',
    properties: { id: `${lng},${lat}`, level: 0, total: 1, home },
    geometry: { type: 'Polygon', coordinates: [ring] },
  };
}

describe('world cells', () => {
  it('lets through the tiles on or beside a recorded cell, across the antimeridian too, and no others', () => {
    const cells = recordedCells([cellAt([179.9, 1]), cellAt([10, 50], false)]);
    expect(mayHoldRecords(cells, 4, { x: 15, y: 7 })).toBe(true);
    // Two cells east, past 180°: the margin wraps.
    expect(mayHoldRecords(cells, 8, { x: 0, y: 127 })).toBe(true);
    expect(mayHoldRecords(cells, 8, { x: 40, y: 127 })).toBe(false);
    // A copy past the antimeridian, not the cell's home, isn't a record.
    expect(mayHoldRecords(cells, 4, { x: 8, y: 5 })).toBe(false);
  });

  it('asks for every tile at coarse levels, where there is little to skip', () => {
    expect(mayHoldRecords(recordedCells([]), 3, { x: 0, y: 0 })).toBe(true);
  });
});
