/** Spread's cells cut to the share image's area, and a heat map's baseline over them. */
import { baselineWithin, cellsWithin } from '~/lib/analyse/spreadWithin';
import type { HeatBaseline, SpreadCells } from '~/lib/analyse/spread';
import type { Hex } from '~/lib/map/occGrid';

/** A square cell centred on a point, as a hex is drawn (its ring closed). */
function cellAt(id: string, lng: number, lat: number): Hex {
  const corners = [
    [lng - 1, lat - 1],
    [lng + 1, lat - 1],
    [lng + 1, lat + 1],
    [lng - 1, lat + 1],
  ];
  return {
    type: 'Feature',
    properties: { id, level: 4, total: 1, home: true },
    geometry: { type: 'Polygon', coordinates: [[...corners, corners[0]!]] },
  };
}

const CELLS: SpreadCells = {
  tiles: [],
  hexes: new Map([
    ['near', cellAt('near', 0, 50)],
    ['far', cellAt('far', 100, 50)],
    ['pacific', cellAt('pacific', -175, 50)],
  ]),
  firstYears: new Map([
    ['near', 2001],
    ['far', 2002],
    ['pacific', 2003],
  ]),
  countsBefore: new Map([['near', 4]]),
  countsByYear: new Map([
    [
      2001,
      new Map([
        ['near', 2],
        ['far', 3],
      ]),
    ],
  ]),
};

describe('cellsWithin', () => {
  it('keeps the cells centred in the bounds, with their years and counts', () => {
    const shown = cellsWithin(CELLS, [-10, 40, 10, 60]);
    expect([...shown.hexes.keys()]).toEqual(['near']);
    expect([...shown.firstYears]).toEqual([['near', 2001]]);
    expect([...shown.countsBefore]).toEqual([['near', 4]]);
    expect([...shown.countsByYear.get(2001)!]).toEqual([['near', 2]]);
  });

  it('finds cells past 180° on a flat map that crosses it, and none outside its latitudes', () => {
    expect([...cellsWithin(CELLS, [170, 40, 190, 60]).hexes.keys()]).toEqual(['pacific']);
    expect([...cellsWithin(CELLS, [-200, 40, -170, 60]).hexes.keys()]).toEqual(['pacific']);
    expect(cellsWithin(CELLS, [-10, -60, 10, -40]).hexes.size).toBe(0);
  });
});

describe('baselineWithin', () => {
  const at = (year: number, id: string) => (id === 'near' ? year : 1);

  it("totals a share's baseline over the cells shown", () => {
    const share: HeatBaseline = { property: 'share', at, totalAt: () => 999 };
    expect(baselineWithin(share, ['near', 'far']).totalAt(2001)).toBe(2002);
  });

  it("leaves the world's rate, and no baseline, as they are", () => {
    const rate: HeatBaseline = { property: 'rate', at, totalAt: () => 999 };
    expect(baselineWithin(rate, ['near'])).toBe(rate);
    expect(baselineWithin(null, ['near'])).toBeNull();
    expect(baselineWithin(undefined, ['near'])).toBeUndefined();
  });
});
