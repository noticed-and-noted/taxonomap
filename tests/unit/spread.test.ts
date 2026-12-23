// @vitest-environment jsdom
/** Analyse's Spread: first years per place, yearly arrivals, the cells drawn, and loading them from GBIF's tiles. */
import type { Hex } from '~/lib/map/occGrid';

// One copy for the mocks and the tests, which resetting the modules would otherwise split in two.
const fake = await vi.hoisted(() => import('./helpers/spread'));
const { cellAt, COMMON_TAXON, gbif, hex, RECORD_TILE, stubSpreadTiles, TILE_CELLS } = fake;
vi.mock('~/lib/map/hexDecoder', () => fake.hexDecoderFake);
vi.mock('~/lib/gbif', async (importOriginal) => ({
  ...(await importOriginal<typeof import('~/lib/gbif')>()),
  ...fake.countsFake,
}));

beforeEach(() => {
  // Spread keeps the tiles it loads: each test starts with none.
  vi.resetModules();
  stubSpreadTiles();
});
afterEach(() => vi.unstubAllGlobals());

describe('firstYears', () => {
  it('counts from another minimum of records when asked', async () => {
    const { firstYears, withMinRecords } = await import('~/lib/analyse/spread');
    const countsByYear = new Map([
      [2001, new Map([['slow', 2]])],
      [2002, new Map([['slow', 3]])],
    ]);
    expect(Object.fromEntries(firstYears(new Map(), countsByYear, 2001, 5))).toEqual({ slow: 2002 });
    const cells = {
      tiles: [],
      hexes: new Map(),
      firstYears: new Map([['slow', 2001]]),
      countsBefore: new Map(),
      countsByYear,
    };
    expect(withMinRecords(cells, 2)).toBe(cells);
    expect(Object.fromEntries(withMinRecords(cells, 1).firstYears)).toEqual({ slow: 2001 });
    expect(withMinRecords(cells, 10).firstYears.size).toBe(0);
  });

  it('dates each place from the year its running total reaches two', async () => {
    const { firstYears } = await import('~/lib/analyse/spread');
    const found = firstYears(
      new Map([
        ['before', 3],
        ['once', 1],
      ]),
      new Map([
        [
          2001,
          new Map([
            ['once', 1],
            ['slow', 1],
          ]),
        ],
        [2000, new Map([['fast', 2]])],
        [2002, new Map([['slow', 1]])],
      ]),
      2000,
    );
    expect(Object.fromEntries(found)).toEqual({ before: 1999, fast: 2000, once: 2001, slow: 2002 });
  });
});

describe('yearlyArrivals', () => {
  it('counts the places new each year and those recorded before it', async () => {
    const { yearlyArrivals } = await import('~/lib/analyse/spread');
    const found = new Map([
      ['early', 1999],
      ['a', 2000],
      ['b', 2002],
      ['c', 2002],
      ['late', 2010],
    ]);
    expect(yearlyArrivals(found, 2000, 2002)).toEqual([
      { year: 2000, added: 1, before: 1 },
      { year: 2001, added: 0, before: 2 },
      { year: 2002, added: 2, before: 2 },
    ]);
  });
});

describe('spreadCollection', () => {
  const cells = {
    tiles: [],
    hexes: new Map([
      ['old', hex('old', 4)],
      ['new', hex('new', 2)],
      ['later', hex('later', 2)],
    ]),
    firstYears: new Map([
      ['old', 2001],
      ['new', 2005],
      ['later', 2009],
    ]),
    countsBefore: new Map([['old', 3]]),
    countsByYear: new Map([
      [
        2005,
        new Map([
          ['new', 2],
          ['old', 1],
        ]),
      ],
      [2009, new Map([['later', 2]])],
    ]),
  };

  it('draws the cells first recorded in the year as new and earlier ones as before', async () => {
    const { spreadCollection } = await import('~/lib/analyse/spread');
    const states = spreadCollection(cells, 2005).features.map((feature) => feature.properties);
    expect(states).toEqual([
      { id: 'old', firstYear: 2001, state: 'before' },
      { id: 'new', firstYear: 2005, state: 'new' },
    ]);
  });

  it('draws only the cells with records in the year itself when asked, first recorded then or before', async () => {
    const { spreadCollection } = await import('~/lib/analyse/spread');
    const states = (year: number) => spreadCollection(cells, year, true).features.map((feature) => feature.properties);
    expect(states(2005)).toEqual([
      { id: 'old', firstYear: 2001, state: 'before' },
      { id: 'new', firstYear: 2005, state: 'new' },
    ]);
    expect(states(2009)).toEqual([{ id: 'later', firstYear: 2009, state: 'new' }]);
  });

  it('draws a heat map of records up to the year, or in the year alone', async () => {
    const { heatCollection } = await import('~/lib/analyse/spread');
    const totals = (isYearOnly: boolean) =>
      heatCollection(cells, 2005, isYearOnly).features.map((feature) => feature.properties);
    expect(totals(false)).toEqual([
      { id: 'old', total: 4 },
      { id: 'new', total: 2 },
    ]);
    expect(totals(true)).toEqual([
      { id: 'new', total: 2 },
      { id: 'old', total: 1 },
    ]);
    const atLeastThree = heatCollection(cells, 2005, false, null, 3).features.map((feature) => feature.properties);
    expect(atLeastThree).toEqual([{ id: 'old', total: 4 }]);
  });
});

describe('the adjusted heat map', () => {
  const cells = {
    tiles: [],
    hexes: new Map([
      ['a', hex('a', 4)],
      ['b', hex('b', 2)],
    ]),
    firstYears: new Map([
      ['a', 1999],
      ['b', 2001],
    ]),
    countsBefore: new Map([['a', 50]]),
    countsByYear: new Map([
      [2000, new Map([['a', 1]])],
      [
        2001,
        new Map([
          ['a', 3],
          ['b', 1],
        ]),
      ],
    ]),
  };

  it("shares each cell's records with its baseline over the range, leaving out years before it", async () => {
    const { heatCollection } = await import('~/lib/analyse/spread');
    const group = {
      property: 'share' as const,
      at: (_year: number, id: string) => (id === 'a' ? 10 : 4),
      totalAt: () => 14,
    };
    const shares = heatCollection(cells, 2001, false, group).features.map((feature) => feature.properties);
    expect(shares).toEqual([
      { id: 'a', share: 0.2 },
      { id: 'b', share: 0.125 },
    ]);
  });

  it('gives records per million of a yearly total', async () => {
    const { heatCollection } = await import('~/lib/analyse/spread');
    const world = { property: 'rate' as const, at: () => 2_000_000, totalAt: () => 2_000_000 };
    const rates = heatCollection(cells, 2001, true, world).features.map((feature) => feature.properties);
    expect(rates).toEqual([
      { id: 'a', rate: 1.5 },
      { id: 'b', rate: 0.5 },
    ]);
  });

  it("shares each cell's records with the species' own that year", async () => {
    const { cellTotals, heatCollection, totalsBaseline } = await import('~/lib/analyse/spread');
    const species = totalsBaseline('speciesShare', cellTotals(cells).byYear);
    const shares = heatCollection(cells, 2001, true, species).features.map((feature) => feature.properties);
    expect(shares).toEqual([
      { id: 'a', speciesShare: 0.75 },
      { id: 'b', speciesShare: 0.25 },
    ]);
  });
});

describe("Spread's bars", () => {
  const cells = {
    tiles: [],
    hexes: new Map([
      ['a', hex('a', 4)],
      ['b', hex('b', 2)],
    ]),
    firstYears: new Map([
      ['a', 1999],
      ['b', 2001],
    ]),
    countsBefore: new Map([['a', 6]]),
    countsByYear: new Map([
      [2000, new Map([['a', 2]])],
      [
        2001,
        new Map([
          ['a', 1],
          ['b', 3],
        ]),
      ],
    ]),
  };

  it('counts the cells recorded each year, and those of them first recorded then', async () => {
    const { yearlyPresence } = await import('~/lib/analyse/spread');
    expect(yearlyPresence(cells, 2000, 2001)).toEqual([
      { year: 2000, value: 1, fresh: 0 },
      { year: 2001, value: 2, fresh: 1 },
    ]);
  });

  it("adds up the heat map's records, up to each year or each year alone, as the map does", async () => {
    const { cellTotals, yearlyHeat } = await import('~/lib/analyse/spread');
    const values = (isYearOnly: boolean) =>
      yearlyHeat(cellTotals(cells), [2000, 2001], isYearOnly, null).map((bar) => bar.value);
    expect(values(false)).toEqual([8, 12]);
    expect(values(true)).toEqual([2, 4]);
  });

  it('shares the records with the baseline from the range on', async () => {
    const { cellTotals, yearlyHeat } = await import('~/lib/analyse/spread');
    const group = { property: 'share' as const, at: () => 0, totalAt: (year: number) => (year === 2000 ? 10 : 30) };
    expect(yearlyHeat(cellTotals(cells), [2001, 2001], false, group)).toEqual([{ year: 2001, value: 0.15, fresh: 0 }]);
  });

  it("arranges live counts over the cells' years, the earlier ones (with a year) together", async () => {
    const { totalsOver, yearlyHeat } = await import('~/lib/analyse/spread');
    const live = totalsOver(
      new Map([
        [0, 50],
        [1990, 3],
        [1999, 4],
        [2000, 10],
        [2005, 99],
      ]),
      cells,
    );
    expect(live).toEqual({
      before: 7,
      byYear: new Map([
        [2000, 10],
        [2001, 0],
      ]),
    });
    expect(yearlyHeat(live, [2000, 2001], false, null).map((bar) => bar.value)).toEqual([17, 17]);
  });
});

describe('loading the spread', () => {
  it('sums up the world from one tile, dating its cells and naming the tiles that hold records', async () => {
    const { loadSpreadSummary } = await import('~/lib/analyse/spread');
    const summary = await loadSpreadSummary({ taxonKey: 5 }, [2000, 2001], new AbortController().signal);
    expect(gbif.tilesAsked).toEqual(['0/0/0']);
    expect(Object.fromEntries(summary.cells.firstYears)).toEqual({ world: 1999 });
    expect(summary.recordTiles.map(({ x, y }) => `${x}/${y}`).sort()).toEqual(['7/7', '7/8', '8/7', '8/8']);
  });

  it('asks only the tiles shown, each once for every year, and dates the cells', async () => {
    const { loadSpreadCells } = await import('~/lib/analyse/spread');
    const cells = await loadSpreadCells({ taxonKey: 5 }, [2000, 2001], RECORD_TILE, new AbortController().signal);
    expect(gbif.tilesAsked).toEqual(['4/8/7']);
    expect(Object.fromEntries(cells.firstYears)).toEqual({ b: 1999, a: 2001 });
    expect(Object.fromEntries(cells.countsBefore)).toEqual({ b: 5 });
    expect(Object.fromEntries(cells.countsByYear.get(2000)!)).toEqual({ a: 1, c: 1 });
    expect([...cells.hexes.keys()].sort()).toEqual(['a', 'b', 'c', 'd']);
    expect(cells.hexes.get('a')!.properties.years).toBeUndefined();
  });

  it('asks GBIF for each tile once, empty ones included', async () => {
    const { loadSpreadCells } = await import('~/lib/analyse/spread');
    await loadSpreadCells({ taxonKey: 5 }, [2000, 2001], RECORD_TILE, new AbortController().signal);
    gbif.tileStatus = 404;
    await loadSpreadCells({ taxonKey: 6 }, [2000, 2000], RECORD_TILE, new AbortController().signal);
    gbif.tilesAsked = [];
    await loadSpreadCells({ taxonKey: 5 }, [2000, 2001], RECORD_TILE, new AbortController().signal);
    await loadSpreadCells({ taxonKey: 6 }, [2000, 2000], RECORD_TILE, new AbortController().signal);
    expect(gbif.tilesAsked).toEqual([]);
  });

  it('asks for no records before the earliest year when stepping from its start', async () => {
    TILE_CELLS['6/32/28 in 1500'] = [cellAt('first', 2, [10, 10])];
    const { loadSpreadStep } = await import('~/lib/analyse/spread');
    const signal = new AbortController().signal;
    const cells = await loadSpreadStep({ taxonKey: 5 }, [1500, 1501], 1500, [{ x: 32, y: 28 }], signal, 6);
    expect(gbif.tilesAsked).toEqual(['6/32/28 in 1500']);
    expect(cells.countsBefore.size).toBe(0);
    expect(Object.fromEntries(cells.firstYears)).toEqual({ first: 1500 });
  });

  it('treats a missing tile as no records', async () => {
    gbif.tileStatus = 404;
    const { loadSpreadCells } = await import('~/lib/analyse/spread');
    const cells = await loadSpreadCells({ taxonKey: 5 }, [2000, 2000], RECORD_TILE, new AbortController().signal);
    expect(cells.firstYears.size).toBe(0);
  });

  it('treats an ad hoc tile’s empty-tile 400 as no records', async () => {
    vi.stubGlobal('fetch', async () => new Response('Tile is missing the expected layer: occurrence', { status: 400 }));
    const { loadSpreadCells } = await import('~/lib/analyse/spread');
    const cells = await loadSpreadCells({ taxonKey: 5 }, [2000, 2001], RECORD_TILE, new AbortController().signal);
    expect(cells.firstYears.size).toBe(0);
  });

  it('fails on a GBIF error, marking GBIF as struggling when it is overloaded', async () => {
    const { loadSpreadCells } = await import('~/lib/analyse/spread');
    const { $gbifStale } = await import('~/lib/gbif');
    $gbifStale.set(false);
    gbif.tileStatus = 400;
    await expect(loadSpreadCells({}, [2000, 2000], RECORD_TILE, new AbortController().signal)).rejects.toThrow('400');
    expect($gbifStale.get()).toBe(false);
    gbif.tileStatus = 503;
    await expect(loadSpreadCells({}, [2000, 2000], RECORD_TILE, new AbortController().signal)).rejects.toThrow('503');
    expect($gbifStale.get()).toBe(true);
    gbif.tileStatus = 429;
    await expect(loadSpreadCells({}, [2000, 2000], RECORD_TILE, new AbortController().signal)).rejects.toThrow('429');
  });

  it("lists each country's records and first year from one request, over all years", async () => {
    gbif.countryYears = new Map([
      [
        'GB',
        {
          count: 40,
          years: new Map([
            [1995, 2],
            [1990, 1],
          ]),
        },
      ],
      ['FR', { count: 3, years: new Map() }],
    ]);
    const { loadCountryRecords } = await import('~/lib/analyse/spread');
    const found = await loadCountryRecords({ taxonKey: 5, year: [2000, 2002] }, new AbortController().signal);
    expect(found).toEqual([
      { code: 'GB', count: 40, firstYear: 1990 },
      { code: 'FR', count: 3, firstYear: null },
    ]);
    expect(gbif.facetFilters.at(-1)).toEqual({ taxonKey: 5 });
  });

  it('builds the world tile from the filter', async () => {
    const { worldTileUrl } = await import('~/lib/gbif');
    const url = new URL(worldTileUrl({ taxonKey: 5, year: [2004, 2004] }, 200));
    expect(url.pathname).toBe('/v2/map/occurrence/density/0/0/0.mvt');
    expect(url.searchParams.get('hexPerTile')).toBe('200');
    expect(url.searchParams.get('year')).toBe('2004');
  });
});

describe('spreadLevel', () => {
  it("follows the map's level between the coarsest and finest", async () => {
    const { spreadLevel, SPREAD_FINEST_LEVEL, SPREAD_GRID_LEVEL } = await import('~/lib/analyse/spread');
    expect(spreadLevel(2)).toBe(SPREAD_GRID_LEVEL);
    expect(spreadLevel(6)).toBe(6);
    expect(spreadLevel(12)).toBe(SPREAD_FINEST_LEVEL);
  });
});

describe('boundsTiles', () => {
  it('lists the tiles a view covers, across the antimeridian too', async () => {
    const { boundsTiles } = await import('~/lib/analyse/spread');
    const names = (bounds: [number, number, number, number]) => boundsTiles(bounds, 4).map(({ x, y }) => `${x}/${y}`);
    expect(names([1, 1, 30, 10])).toEqual(['8/7', '9/7']);
    expect(names([170, 1, -170, 10])).toEqual(['15/7', '0/7']);
  });
});

describe('loadCountsByYear', () => {
  it("totals each cell's records in each year of the range in the tiles given, and the world's", async () => {
    const { loadCountsByYear } = await import('~/lib/analyse/spread');
    const signal = new AbortController().signal;
    gbif.yearFacets = [{ name: '2000', count: 7 }];
    const counts = await loadCountsByYear({ taxonKey: 212 }, [{ x: 8, y: 7 }], [2000, 2001], signal);
    expect(gbif.tilesAsked).toEqual(['4/8/7']);
    expect([...counts.byYear.keys()]).toEqual([2000, 2001]);
    expect(Object.fromEntries(counts.byYear.get(2000)!)).toEqual({ a: 1, c: 1 });
    expect(Object.fromEntries(counts.totals)).toEqual({ 2000: 7 });
    gbif.yearFacets = null;
  });
});

describe('a taxon whose tiles carry no years', () => {
  it("gives each world tile's records, year by year, to the cells near it, or else the nearest", async () => {
    const { loadSpreadCells } = await import('~/lib/analyse/spread');
    const cells = await loadSpreadCells(
      { taxonKey: Number(COMMON_TAXON) },
      [2000, 2001],
      RECORD_TILE,
      new AbortController().signal,
    );
    expect(Object.fromEntries(cells.countsBefore)).toEqual({ near: 3 });
    expect(Object.fromEntries(cells.countsByYear.get(2000)!)).toEqual({ near: 1, west: 2 });
    expect(Object.fromEntries(cells.countsByYear.get(2001)!)).toEqual({ far: 2 });
    expect(Object.fromEntries(cells.firstYears)).toEqual({ near: 1999, west: 2000, far: 2001 });
  });

  it('gives the page a turn between years once a frame of sharing has run, counting the same', async () => {
    const { loadSpreadCells } = await import('~/lib/analyse/spread');
    let clock = 0;
    const now = vi.spyOn(performance, 'now').mockImplementation(() => (clock += 20));
    const load = () =>
      loadSpreadCells({ taxonKey: Number(COMMON_TAXON) }, [2000, 2001], RECORD_TILE, new AbortController().signal);
    // Twice, as on a zoom, the second sharing the world cells already placed.
    await load();
    const cells = await load();
    now.mockRestore();
    expect(Object.fromEntries(cells.countsByYear.get(2000)!)).toEqual({ near: 1, west: 2 });
    expect(Object.fromEntries(cells.countsByYear.get(2001)!)).toEqual({ far: 2 });
  });

  it('sums up the world from a whole-world tile for each year', async () => {
    const { loadSpreadSummary } = await import('~/lib/analyse/spread');
    const filter = { taxonKey: Number(COMMON_TAXON) };
    const summary = await loadSpreadSummary(filter, [2000, 2001], new AbortController().signal);
    expect(Object.fromEntries(summary.cells.countsBefore)).toEqual({ w10: 3 });
    expect(Object.fromEntries(summary.cells.firstYears)).toEqual({ w10: 1999, w14: 2000, w30: 2001, w60: 2001 });
  });

  it('asks for no years before the range when it starts at the earliest year', async () => {
    const { loadSpreadSummary } = await import('~/lib/analyse/spread');
    await loadSpreadSummary({ taxonKey: Number(COMMON_TAXON) }, [1500, 1501], new AbortController().signal);
    expect(gbif.tilesAsked.filter((name) => name.includes(','))).toEqual([]);
  });
});

describe('recordTiles', () => {
  /** A world cell spanning these longitudes and latitudes. */
  function cellOver([west, east]: [number, number], [south, north]: [number, number]): Hex {
    const ring = [
      [west, south],
      [east, south],
      [east, north],
      [west, north],
      [west, south],
    ];
    return {
      type: 'Feature',
      properties: { id: 'cell', level: 4, total: 1, home: true },
      geometry: { type: 'Polygon', coordinates: [ring] },
    };
  }

  it('takes the tile a cell is in, and its neighbour when the cell is near the edge', async () => {
    const { recordTiles } = await import('~/lib/analyse/spread');
    expect(recordTiles([cellOver([5, 6], [10, 11])], 4)).toEqual([{ x: 8, y: 7 }]);
    expect(recordTiles([cellOver([22, 22.4], [10, 11])], 4)).toEqual([
      { x: 8, y: 7 },
      { x: 9, y: 7 },
    ]);
  });

  it('wraps past the antimeridian', async () => {
    const { recordTiles } = await import('~/lib/analyse/spread');
    expect(recordTiles([cellOver([179.5, 180.5], [10, 11])], 4)).toEqual([
      { x: 15, y: 7 },
      { x: 0, y: 7 },
    ]);
  });
});

describe('Spread with gaps in its counts', () => {
  const cells = {
    tiles: [],
    hexes: new Map([
      ['a', hex('a', 2)],
      ['z', hex('z', 1)],
    ]),
    firstYears: new Map([['a', 2005]]),
    countsBefore: new Map(),
    countsByYear: new Map([
      [
        2005,
        new Map([
          ['a', 2],
          ['z', 1],
          ['empty', 0],
        ]),
      ],
    ]),
  };

  it('skips years with no counts, cells never dated and cells not yet first recorded', async () => {
    const { yearlyPresence } = await import('~/lib/analyse/spread');
    expect(yearlyPresence(cells, 2004, 2005)).toEqual([
      { year: 2004, value: 0, fresh: 0 },
      { year: 2005, value: 1, fresh: 1 },
    ]);
    const later = { ...cells, firstYears: new Map([['a', 2006]]) };
    expect(yearlyPresence(later, 2005, 2005)).toEqual([{ year: 2005, value: 0, fresh: 0 }]);
  });

  it('draws a year with no counts as nothing, and leaves out a cell its baseline never recorded', async () => {
    const { heatCollection, totalsBaseline } = await import('~/lib/analyse/spread');
    expect(heatCollection(cells, 2006, true).features).toEqual([]);
    const sparse = {
      property: 'share' as const,
      at: (_year: number, id: string) => (id === 'a' ? 4 : 0),
      totalAt: () => 4,
    };
    expect(heatCollection(cells, 2005, true, sparse).features.map((feature) => feature.properties)).toEqual([
      { id: 'a', share: 0.5 },
    ]);
    expect(totalsBaseline('speciesShare', new Map([[2005, 4]])).totalAt(1990)).toBe(0);
  });
});
