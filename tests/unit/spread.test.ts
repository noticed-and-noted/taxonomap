// @vitest-environment jsdom
/** Analyse's Spread: first years per place, yearly arrivals, the cells drawn, and loading them from GBIF's tiles. */
import type { Hex } from '~/lib/map/occGrid';

const gbif = vi.hoisted(() => ({
  tileStatus: 200,
  countryYears: new Map<string, { count: number; years: Map<number, number> }>(),
  tilesAsked: [] as string[],
  yearFacets: null as { name: string; count: number }[] | null,
  facetFilters: [] as unknown[],
}));

/** A cell with a total, its id standing for its place, just north-east of 0°, 0°. */
function hex(id: string, total: number, home = true, years?: Record<string, number>): Hex {
  return {
    type: 'Feature',
    properties: { id, total, home, ...(years && { years }) },
    geometry: {
      type: 'Polygon',
      coordinates: [
        [
          [0, 0],
          [1, 0],
          [1, 1],
          [0, 0],
        ],
      ],
    },
  };
}

/**
 * Cells by tile in the fake GBIF: the world tile has records near 0°, 0°, which fall in level-4 tile 8/7. There "a"
 * arrives slowly, "b" before the range, and "c" never reaches two (its records with no year don't count).
 */
const TILE_CELLS: Record<string, Hex[]> = {
  '0/0/0': [hex('world', 14, true, { 1999: 5, 2000: 2, 2001: 1 }), hex('world', 9, false, { 2001: 9 })],
  '4/8/7': [
    hex('a', 2, true, { 2000: 1, 2001: 1 }),
    // Decoded without its years, as a tile might give it: it counts for nothing.
    hex('d', 1),
    hex('b', 5, true, { 1999: 5 }),
    hex('c', 1, true, { 0: 4, 2000: 1 }),
    hex('a', 9, false, { 2001: 9 }),
  ],
};

/** The level-4 tile holding the fake GBIF's records. */
const RECORD_TILE = [{ x: 8, y: 7 }];

/** A taxon whose tiles, like a common one's at GBIF, carry no records by year. */
const COMMON_TAXON = '999';

/** A small cell, its records by year left out, centred on a point. */
function cellAt(id: string, total: number, [lng, lat]: [number, number]): Hex {
  const ring = [
    [lng - 0.1, lat - 0.1],
    [lng + 0.1, lat - 0.1],
    [lng + 0.1, lat + 0.1],
    [lng - 0.1, lat + 0.1],
    [lng - 0.1, lat - 0.1],
  ];
  return {
    type: 'Feature',
    properties: { id, total, home: true, years: {} },
    geometry: { type: 'Polygon', coordinates: [ring] },
  };
}

/**
 * The common taxon's cells: "near" and "far" in its level-4 tile, and the whole world's records each year, which land
 * by "near", or nowhere near a cell (and so count for none). In 2000 a world cell also lands between "west" (1.2 cells
 * off) and "east" (1.3 cells off), both past the sharing radius, so its records go to "west" alone.
 */
Object.assign(TILE_CELLS, {
  'common 0/0/0': [cellAt('world', 20, [10, 10]), cellAt('world', 4, [30, 30])],
  'common 4/8/7': [
    cellAt('near', 12, [10, 10]),
    cellAt('far', 8, [30, 30]),
    cellAt('west', 1, [13.851562, 10.833306]),
    cellAt('east', 1, [15.860491, 10.833306]),
  ],
  'common 0/0/0 in 1500,1999': [cellAt('w10', 3, [10.2, 9.9])],
  'common 0/0/0 in 2000': [cellAt('w10', 1, [10.2, 9.9]), cellAt('w14', 2, [14.464286, 11.178402])],
  'common 0/0/0 in 2001': [cellAt('w30', 2, [30, 30]), cellAt('w60', 5, [60, 60])],
});

vi.mock('~/lib/map/hexDecoder', () => ({
  decodeOffThread: async (data: ArrayBuffer, tile: unknown) => {
    // The real decoder posts the tile to a worker, which can't take a Vue proxy.
    structuredClone(tile);
    return TILE_CELLS[new TextDecoder().decode(data)] ?? [];
  },
}));

vi.mock('~/lib/gbif', async (importOriginal) => ({
  ...(await importOriginal<typeof import('~/lib/gbif')>()),
  occurrenceFacets: async (filter: unknown) => {
    gbif.facetFilters.push(filter);
    return { count: 0, facets: gbif.yearFacets ? { year: gbif.yearFacets } : {} };
  },
  countryYearCounts: async (filter: unknown) => {
    gbif.facetFilters.push(filter);
    return gbif.countryYears;
  },
}));

beforeEach(async () => {
  // The last test's stores may still have a URL write pending, which would land on the next test's address as its
  // fresh stores load: cancel it first.
  (await import('~/stores/url-sync')).__resetUrlSync();
  // Spread keeps the tiles it loads: each test starts with none.
  vi.resetModules();
  gbif.tileStatus = 200;
  gbif.tilesAsked = [];
  vi.stubGlobal('fetch', async (url: string) => {
    const { pathname, searchParams } = new URL(url);
    const tile = pathname.split('/').slice(-3).join('/').replace('.mvt', '');
    const years = searchParams.get('year');
    const asked = [searchParams.get('taxonKey') === COMMON_TAXON && 'common', tile, years && `in ${years}`];
    const name = asked.filter(Boolean).join(' ');
    gbif.tilesAsked.push(name);
    return new Response(gbif.tileStatus === 200 ? name : null, { status: gbif.tileStatus });
  });
});
afterEach(async () => {
  vi.unstubAllGlobals();
  // Before the next test's module reset: a URL write this test's stores left pending would overwrite its link.
  (await import('~/stores/url-sync')).__resetUrlSync();
});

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

describe('Spread on the map', () => {
  async function loadSpreadStores(search: string) {
    vi.resetModules();
    window.matchMedia = vi.fn().mockReturnValue({ matches: false }) as unknown as typeof window.matchMedia;
    history.replaceState(null, '', `/${search}`);
    return { ...(await import('~/stores/spread')), ...(await import('~/stores/analyse')) };
  }

  const cells = {
    tiles: [],
    hexes: new Map([['a', hex('a', 2)]]),
    firstYears: new Map([['a', 2005]]),
    countsBefore: new Map(),
    countsByYear: new Map([[2005, new Map([['a', 2]])]]),
  };

  it('keeps the year inside the years included, and uses the last when none is picked', async () => {
    expect((await loadSpreadStores('?analyse=1&ayr=2001-2010')).$spreadYear.get()).toBe(2010);
    expect((await loadSpreadStores('?analyse=1&ayr=2001-2010&ay=1990')).$spreadYear.get()).toBe(2001);
    expect((await loadSpreadStores('?analyse=1&ayr=2001-2010&ay=2004')).$spreadYear.get()).toBe(2004);
    expect((await loadSpreadStores('?ay=20x4')).$analyseYear.get()).toBeNull();
  });

  it('draws the cells only in Analyse, in Spread, once loaded', async () => {
    const stores = await loadSpreadStores('?analyse=1&ak=1&av=spread&ay=2005');
    // Nothing, not the occurrence hexes, while the cells load.
    expect(stores.$spreadMap.get()?.features).toEqual([]);
    stores.$loadedSpreadCells.set(cells);
    expect(stores.$spreadMap.get()?.features).toHaveLength(1);
    // In a later year the cell is still drawn, as recorded before it.
    stores.$analyseYear.set(2006);
    expect(stores.$spreadMap.get()?.features[0]?.properties).toMatchObject({ state: 'before' });
    stores.$analyseView.set('migration');
    expect(stores.$spreadMap.get()).toBeNull();
  });

  it("holds the species' last drawing while its cells reload, but not another species'", async () => {
    const stores = await loadSpreadStores('?analyse=1&ak=1&av=spread&ay=2005');
    stores.$loadedSpreadCells.set(cells);
    expect(stores.$spreadMap.get()?.features).toHaveLength(1);
    stores.$loadedSpreadCells.set(null);
    expect(stores.$spreadMap.get()?.features).toHaveLength(1);
    stores.$analyseTaxon.set(2);
    expect(stores.$spreadMap.get()?.features).toEqual([]);
  });

  it("holds the last drawing on a new year until cells loaded by step are for it, so new cells don't blink", async () => {
    const stores = await loadSpreadStores('?analyse=1&ak=1&av=spread&ayr=2001-2010&ay=2005');
    stores.$loadedSpreadCells.set({ ...cells, stepYear: 2005 });
    expect(stores.$spreadMap.get()?.features[0]?.properties).toMatchObject({ state: 'new' });
    stores.$analyseYear.set(2006);
    expect(stores.$spreadMap.get()?.features[0]?.properties).toMatchObject({ state: 'new' });
    stores.$loadedSpreadCells.set({ ...cells, stepYear: 2006 });
    expect(stores.$spreadMap.get()?.features[0]?.properties).toMatchObject({ state: 'before' });
  });

  it('draws a heat map in place of the first records when asked', async () => {
    const stores = await loadSpreadStores('?analyse=1&ak=1&av=spread&ayr=2001-2010&ash=1');
    stores.$loadedSpreadCells.set(cells);
    expect(stores.$spreadMap.get()?.features[0]?.properties).toEqual({ id: 'a', total: 2 });
    expect(stores.$spreadHeatShowing.get()).toBe(true);
  });

  it("points the heat map's legend to the nearest cell, or says Fewest records hides them all", async () => {
    const stores = await loadSpreadStores('?analyse=1&ak=1&av=spread&ayr=2001-2010&ash=1');
    const { $spreadHeatNearest } = await import('~/stores/spread-nearest');
    const { $viewCheck } = await import('~/stores/map-messages');
    stores.$loadedSpreadCells.set(cells);
    stores.$spreadSummary.set({ cells, hasYearCounts: true, recordTiles: [] });
    expect($spreadHeatNearest.get()).toBeNull();
    $viewCheck.set({ isEmpty: true });
    expect($spreadHeatNearest.get()).toMatchObject({
      nearest: { direction: expect.any(String) },
      isHiddenByMinimum: false,
    });
    stores.$analyseMinRecords.set(3);
    expect($spreadHeatNearest.get()).toEqual({ nearest: null, isHiddenByMinimum: true });
  });

  it('draws the first-records bars whatever measure the heat map keeps', async () => {
    const stores = await loadSpreadStores('?analyse=1&ak=1&av=spread&ayr=2001-2010&asa=group');
    stores.$spreadSummary.set({ cells, hasYearCounts: true, recordTiles: [] });
    expect(stores.$spreadBars.get()?.measure).toBe('cells');
  });

  it('starts at the first year a cell appears, leaving off empty years before it', async () => {
    const stores = await loadSpreadStores('?analyse=1&ak=1&av=spread&ayr=1990-2010&ay=1995');
    expect(stores.$spreadRange.get()).toEqual([1990, 2010]);
    stores.$spreadSummary.set({ cells, hasYearCounts: true, recordTiles: [] });
    expect(stores.$spreadRange.get()).toEqual([2005, 2010]);
    expect(stores.$spreadYear.get()).toBe(2005);
    // A cell recorded before the range means Spread starts with the range.
    stores.$spreadSummary.set({
      cells: { ...cells, firstYears: new Map([['a', 1989]]) },
      hasYearCounts: true,
      recordTiles: [],
    });
    expect(stores.$spreadRange.get()).toEqual([1990, 2010]);
    // A cell later than the range still leaves the last year to show.
    stores.$spreadSummary.set({
      cells: { ...cells, firstYears: new Map([['a', 2020]]) },
      hasYearCounts: true,
      recordTiles: [],
    });
    expect(stores.$spreadRange.get()).toEqual([2010, 2010]);
  });

  it('draws the map in place of the occurrence hexes only on Spread with a species', async () => {
    const stores = await loadSpreadStores('?analyse=1&ak=5&av=spread');
    expect(stores.$spreadDrawsMap.get()).toBe(true);
    stores.$analyseView.set('migration');
    expect(stores.$spreadDrawsMap.get()).toBe(false);
    expect((await loadSpreadStores('?analyse=1&ak=1&av=spread')).$spreadDrawsMap.get()).toBe(false);
  });

  it('forgets the year when Analyse is left', async () => {
    const stores = await loadSpreadStores('?analyse=1&ay=2005');
    stores.resetAnalyse();
    expect(stores.$analyseYear.get()).toBeNull();
  });
});

describe('useSpreadCells', () => {
  const flush = () => new Promise((resolve) => setTimeout(resolve));

  it('loads the cells the map shows while Spread shows a species, and clears them otherwise', async () => {
    vi.resetModules();
    window.matchMedia = vi.fn().mockReturnValue({ matches: false }) as unknown as typeof window.matchMedia;
    history.replaceState(null, '', '/?analyse=1&ak=5&av=spread&ayr=2000-2001');
    const { effectScope } = await import('vue');
    const { useSpreadCells } = await import('~/composables/useSpreadCells');
    const { $spreadCells, $spreadSummary, $spreadViewTiles } = await import('~/stores/spread');
    const { $analyseView } = await import('~/stores/analyse');

    const scope = effectScope();
    const load = scope.run(() => useSpreadCells())!;
    expect(load.loading.value).toBe(true);
    await flush();
    expect($spreadSummary.get()).not.toBeNull();
    expect($spreadCells.get()!.firstYears.size).toBe(0);
    $spreadViewTiles.set({ level: 4, tiles: RECORD_TILE });
    await flush();
    expect(Object.fromEntries($spreadCells.get()!.firstYears)).toEqual({ b: 1999, a: 2001 });

    $analyseView.set('migration');
    await flush();
    expect($spreadCells.get()).toBeNull();

    $analyseView.set('spread');
    await flush();
    expect($spreadCells.get()).not.toBeNull();
    scope.stop();
    expect($spreadCells.get()).toBeNull();
  });

  it('says when the tiles in view fail to load, and loads none before the whole-world picture', async () => {
    vi.resetModules();
    window.matchMedia = vi.fn().mockReturnValue({ matches: false }) as unknown as typeof window.matchMedia;
    history.replaceState(null, '', '/?analyse=1&ak=5&av=spread&ayr=2000-2001');
    const { effectScope } = await import('vue');
    const { useSpreadCells } = await import('~/composables/useSpreadCells');
    const { $spreadViewTiles } = await import('~/stores/spread');
    const scope = effectScope();
    const load = scope.run(() => useSpreadCells())!;
    // Moved before the picture is in: the tiles wait for it.
    $spreadViewTiles.set({ level: 4, tiles: RECORD_TILE });
    expect(gbif.tilesAsked).toEqual(['0/0/0']);
    await flush();
    expect(load.error.value).toBeNull();
    gbif.tileStatus = 503;
    $spreadViewTiles.set({ level: 4, tiles: [{ x: 7, y: 7 }] });
    await flush();
    expect(load.error.value).not.toBeNull();
    scope.stop();
  });

  it('drops a load that a newer one replaced', async () => {
    vi.resetModules();
    history.replaceState(null, '', '/?analyse=1&ak=5&av=spread&ayr=2000-2001');
    const { effectScope } = await import('vue');
    const { useSpreadCells } = await import('~/composables/useSpreadCells');
    const { $spreadCells } = await import('~/stores/spread');
    const { $analyseTaxon } = await import('~/stores/analyse');
    const scope = effectScope();
    scope.run(() => useSpreadCells());
    $analyseTaxon.set(6);
    await flush();
    await flush();
    expect($spreadCells.get()).not.toBeNull();
    scope.stop();
  });
});

describe('showSpreadTiles', () => {
  async function storesWithSummary() {
    vi.resetModules();
    window.matchMedia = vi.fn().mockReturnValue({ matches: false }) as unknown as typeof window.matchMedia;
    history.replaceState(null, '', '/?analyse=1&ak=5&av=spread&ayr=2000-2001');
    const stores = { ...(await import('~/stores/spread')), ...(await import('~/stores/spread-tiles')) };
    const cells = {
      tiles: [],
      hexes: new Map(),
      firstYears: new Map(),
      countsBefore: new Map(),
      countsByYear: new Map(),
    };
    stores.$spreadSummary.set({ cells, hasYearCounts: true, recordTiles: [...RECORD_TILE, { x: 7, y: 7 }] });
    return stores;
  }

  it('loads only tiles holding records, adding each new one to those shown before', async () => {
    const stores = await storesWithSummary();
    await stores.showSpreadTiles([...RECORD_TILE, { x: 0, y: 0 }]);
    expect(gbif.tilesAsked).toEqual(['4/8/7']);
    expect(Object.fromEntries(stores.$spreadCells.get()!.firstYears)).toEqual({ b: 1999, a: 2001 });

    await stores.showSpreadTiles(RECORD_TILE);
    expect(gbif.tilesAsked).toEqual(['4/8/7']);

    await stores.showSpreadTiles([{ x: 7, y: 7 }]);
    expect(gbif.tilesAsked).toEqual(['4/8/7', '4/7/7']);
    expect(stores.$loadedSpreadCells.get()!.tiles).toHaveLength(2);
    expect(stores.$spreadCells.get()!.firstYears.has('a')).toBe(true);
    expect(stores.$spreadTilesLoading.get()).toBe(false);
  });

  it("loads the map's finer tiles where the records are, and goes back to coarser ones", async () => {
    const stores = await storesWithSummary();
    await stores.showSpreadTiles(
      [
        { x: 32, y: 28 },
        { x: 0, y: 0 },
      ],
      6,
    );
    expect(gbif.tilesAsked).toEqual(['6/32/28']);
    expect(stores.$spreadLevel.get()).toBe(6);

    await stores.showSpreadTiles(RECORD_TILE, 4);
    expect(gbif.tilesAsked).toEqual(['6/32/28', '4/8/7']);
    expect(stores.$spreadLevel.get()).toBe(4);
    expect(stores.$loadedSpreadCells.get()!.tiles).toEqual(RECORD_TILE);
  });

  it('loads a taxon without yearly counts a year at a time when finer, reusing tiles as it steps', async () => {
    Object.assign(TILE_CELLS, {
      '6/32/28 in 1500,1999': [cellAt('old', 3, [10, 10])],
      '6/32/28 in 1500,2000': [cellAt('old', 3, [10, 10]), cellAt('mid', 2, [11, 10])],
      '6/32/28 in 1500,2001': [cellAt('old', 4, [10, 10]), cellAt('mid', 2, [11, 10]), cellAt('fresh', 2, [12, 10])],
    });
    const stores = await storesWithSummary();
    const { $analyseYear } = await import('~/stores/analyse');
    stores.$spreadSummary.set({ ...stores.$spreadSummary.get()!, hasYearCounts: false });

    await stores.showSpreadTiles([{ x: 32, y: 28 }], 6);
    expect(gbif.tilesAsked).toEqual(['6/32/28 in 1500,1999', '6/32/28 in 1500,2000', '6/32/28 in 1500,2001']);
    const cells = stores.$loadedSpreadCells.get()!;
    expect(Object.fromEntries(cells.firstYears)).toEqual({ old: 1999, mid: 2000, fresh: 2001 });
    expect(Object.fromEntries(cells.countsByYear.get(2001)!)).toEqual({ old: 1, fresh: 2 });
    expect(stores.$spreadLevel.get()).toBe(6);

    $analyseYear.set(2000);
    await stores.showSpreadTiles([{ x: 32, y: 28 }], 6);
    expect(gbif.tilesAsked).toHaveLength(3);
    expect(Object.fromEntries(stores.$loadedSpreadCells.get()!.firstYears)).toEqual({ old: 1999, mid: 2000 });
  });

  it('forgets the tiles shown on reset', async () => {
    const stores = await storesWithSummary();
    await stores.showSpreadTiles(RECORD_TILE);
    stores.resetSpreadTiles();
    expect(stores.$loadedSpreadCells.get()).toBeNull();
    await stores.showSpreadTiles([{ x: 7, y: 7 }]);
    expect(stores.$loadedSpreadCells.get()!.tiles).toEqual([{ x: 7, y: 7 }]);
  });

  it('loads nothing before the whole-world picture is in', async () => {
    const stores = await storesWithSummary();
    stores.$spreadSummary.set(null);
    await stores.showSpreadTiles(RECORD_TILE);
    expect(gbif.tilesAsked).toEqual([]);
    expect(stores.$loadedSpreadCells.get()).toBeNull();
  });

  it('keeps a larger load when a smaller one started before it lands after it', async () => {
    const stores = await storesWithSummary();
    const answer = globalThis.fetch;
    let release: () => void = () => {};
    const isHeld = { first: true };
    vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
      if (url.includes('/4/8/7') && isHeld.first) {
        isHeld.first = false;
        await new Promise<void>((resolve) => (release = resolve));
      }
      return answer(url, init);
    });
    const smaller = stores.showSpreadTiles(RECORD_TILE);
    const larger = stores.showSpreadTiles([{ x: 7, y: 7 }]);
    await larger;
    expect(stores.$loadedSpreadCells.get()!.tiles).toHaveLength(2);
    expect(stores.$spreadTilesLoading.get()).toBe(true);
    release();
    await smaller;
    expect(stores.$loadedSpreadCells.get()!.tiles).toHaveLength(2);
    expect(stores.$spreadTilesLoading.get()).toBe(false);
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

describe('allRecordsByYear', () => {
  it("counts every species' mapped records each year, keeping the filter's other conditions", async () => {
    const { allRecordsByYear } = await import('~/lib/analyse/years');
    gbif.yearFacets = [
      { name: '2004', count: 90 },
      { name: '2005', count: 12 },
    ];
    const found = await allRecordsByYear(
      { taxonKey: 5, taxonKeys: [6], year: [1990, 2000], maxUncertaintyM: 100 },
      [2004, 2005],
      new AbortController().signal,
    );
    expect(Object.fromEntries(found)).toEqual({ 2004: 90, 2005: 12 });
    expect(gbif.facetFilters.at(-1)).toEqual({ maxUncertaintyM: 100, year: [2004, 2005], georeferenced: true });
    gbif.yearFacets = null;
    expect((await allRecordsByYear({}, [2004, 2005], new AbortController().signal)).size).toBe(0);
  });
});

describe('mappedRecordsByYear', () => {
  it("counts the species' mapped records each year, whatever years the filter holds", async () => {
    const { mappedRecordsByYear } = await import('~/lib/analyse/years');
    gbif.yearFacets = [
      { name: '2004', count: 90 },
      { name: '1990', count: 12 },
    ];
    const found = await mappedRecordsByYear({ taxonKey: 5, year: [2010, 2020] }, new AbortController().signal);
    expect(Object.fromEntries(found)).toEqual({ 1990: 12, 2004: 90 });
    expect(gbif.facetFilters.at(-1)).toEqual({ taxonKey: 5, georeferenced: true });
    gbif.yearFacets = null;
    expect((await mappedRecordsByYear({ taxonKey: 5 }, new AbortController().signal)).size).toBe(0);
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
      properties: { id: 'cell', total: 1, home: true },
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

describe("the heat map's baseline", () => {
  const cells = {
    tiles: [],
    hexes: new Map([['a', hex('a', 2)]]),
    firstYears: new Map([['a', 2005]]),
    countsBefore: new Map(),
    countsByYear: new Map([[2005, new Map([['a', 2]])]]),
  };

  async function storesAt(search: string) {
    vi.resetModules();
    window.matchMedia = vi.fn().mockReturnValue({ matches: false }) as unknown as typeof window.matchMedia;
    history.replaceState(null, '', `/${search}`);
    return { ...(await import('~/stores/spread')), ...(await import('~/stores/analyse')) };
  }

  it("shares with the species' own records, drawing its bars as plain records", async () => {
    const stores = await storesAt('?analyse=1&ak=1&av=spread&ayr=2005-2005&ash=1&ame=species');
    stores.$spreadSummary.set({ cells, hasYearCounts: true, recordTiles: [] });
    expect(stores.$spreadHeatBaseline.get()).toBeUndefined();
    expect(stores.$spreadBars.get()).toBeNull();
    stores.$spreadSpeciesTotals.set(new Map([[2005, 3]]));
    expect(stores.$spreadHeatBaseline.get()?.property).toBe('speciesShare');
    expect(stores.$spreadBars.get()).toEqual({ measure: 'records', bars: [{ year: 2005, value: 3, fresh: 0 }] });
  });

  it("shares with the group's records per cell, once they load", async () => {
    const stores = await storesAt('?analyse=1&ak=1&av=spread&ayr=2005-2005&ash=1&ame=group');
    stores.$loadedSpreadCells.set(cells);
    stores.$spreadSummary.set({ cells, hasYearCounts: true, recordTiles: [] });
    stores.$spreadSpeciesTotals.set(new Map([[2005, 2]]));
    expect(stores.$spreadMap.get()?.features).toEqual([]);
    expect(stores.$spreadBars.get()).toBeNull();
    stores.$spreadGroupCounts.set({
      byYear: new Map([[2005, new Map([['a', 8]])]]),
      totals: new Map([[2005, 80]]),
      level: 4,
    });
    const baseline = stores.$spreadHeatBaseline.get()!;
    expect([baseline.at(2005, 'a'), baseline.at(2006, 'a'), baseline.totalAt(2005), baseline.totalAt(2006)]).toEqual([
      8, 0, 80, 0,
    ]);
    expect(stores.$spreadBars.get()?.measure).toBe('share');
  });

  it("gives records per million of every species' that year, once they load", async () => {
    const stores = await storesAt('?analyse=1&ak=1&av=spread&ayr=2005-2005&ash=1&ame=world');
    stores.$spreadSummary.set({ cells, hasYearCounts: true, recordTiles: [] });
    stores.$spreadSpeciesTotals.set(new Map([[2005, 2]]));
    expect(stores.$spreadHeatBaseline.get()).toBeUndefined();
    stores.$spreadWorldTotals.set(new Map([[2005, 4_000_000]]));
    const baseline = stores.$spreadHeatBaseline.get()!;
    expect([baseline.totalAt(2005), baseline.totalAt(2006)]).toEqual([4_000_000, 0]);
    expect(stores.$spreadBars.get()?.measure).toBe('rate');
  });
});

describe('useSpreadBaselines', () => {
  const flush = () => new Promise((resolve) => setTimeout(resolve));

  async function scopeAt(search: string) {
    vi.resetModules();
    window.matchMedia = vi.fn().mockReturnValue({ matches: false }) as unknown as typeof window.matchMedia;
    history.replaceState(null, '', `/${search}`);
    const { effectScope } = await import('vue');
    const { useSpreadBaselines } = await import('~/composables/useSpreadBaselines');
    const scope = effectScope();
    const baselines = scope.run(() => useSpreadBaselines())!;
    return { scope, baselines, ...(await import('~/stores/spread')), ...(await import('~/stores/analyse')) };
  }

  it("loads every species' records each year only for the per-million heat map", async () => {
    gbif.yearFacets = [{ name: '2000', count: 90 }];
    const stores = await scopeAt('?analyse=1&ak=5&av=spread&ayr=2000-2001&ash=1&ame=world');
    // The totals load over several ticks, more of them under coverage, so wait rather than flush once.
    await vi.waitFor(() => expect(stores.$spreadWorldTotals.get()).not.toBeNull());
    expect(Object.fromEntries(stores.$spreadWorldTotals.get()!)).toEqual({ 2000: 90 });
    expect(Object.fromEntries(stores.$spreadSpeciesTotals.get()!)).toEqual({ 2000: 90 });
    expect(stores.$spreadGroupCounts.get()).toBeNull();
    stores.$spreadHeat.set(false);
    await flush();
    expect(stores.$spreadWorldTotals.get()).toBeNull();
    expect(stores.$spreadSpeciesTotals.get()).toBeNull();
    stores.$spreadHeat.set(true);
    stores.$analyseView.set('migration');
    await flush();
    expect(stores.$spreadWorldTotals.get()).toBeNull();
    stores.scope.stop();
    gbif.yearFacets = null;
  });

  it("loads the group's records per cell once the group and the species' tiles are known", async () => {
    const stores = await scopeAt('?analyse=1&ak=5&av=spread&ayr=2000-2001&ash=1&ame=group');
    await flush();
    expect(stores.$spreadGroupCounts.get()).toBeNull();
    stores.$analyseGroup.set({ key: 212, name: 'bird' });
    await flush();
    expect(stores.$spreadGroupCounts.get()).toBeNull();
    stores.$loadedSpreadCells.set({
      tiles: [{ x: 8, y: 7 }],
      hexes: new Map(),
      firstYears: new Map(),
      countsBefore: new Map(),
      countsByYear: new Map(),
    });
    await flush();
    await flush();
    expect([...stores.$spreadGroupCounts.get()!.byYear.keys()]).toEqual([2000, 2001]);
    expect(stores.baselines.error.value).toBeNull();
    // More tiles shown: the counts held still stand for the cells they cover until the new load lands.
    stores.$loadedSpreadCells.set({
      ...stores.$loadedSpreadCells.get()!,
      tiles: [
        { x: 8, y: 7 },
        { x: 7, y: 7 },
      ],
    });
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(stores.$spreadGroupCounts.get()).not.toBeNull();
    await flush();
    stores.scope.stop();
    expect(stores.$spreadGroupCounts.get()).toBeNull();
  });

  it('says when a baseline fails to load, until the settings stop needing it', async () => {
    const stores = await scopeAt('?analyse=1&ak=5&av=spread&ayr=2000-2001&ash=1&ame=group');
    stores.$analyseGroup.set({ key: 212, name: 'bird' });
    gbif.tileStatus = 503;
    stores.$loadedSpreadCells.set({
      tiles: [{ x: 3, y: 3 }],
      hexes: new Map(),
      firstYears: new Map(),
      countsBefore: new Map(),
      countsByYear: new Map(),
    });
    await flush();
    await flush();
    expect(stores.$spreadGroupCounts.get()).toBeNull();
    expect(stores.baselines.error.value).not.toBeNull();
    stores.$analyseMeasure.set('none');
    await flush();
    expect(stores.baselines.error.value).toBeNull();
    stores.scope.stop();
  });
});

describe('useSpreadMeasure', () => {
  it("says the picked year's bar in the words of the map's settings", async () => {
    vi.resetModules();
    window.matchMedia = vi.fn().mockReturnValue({ matches: false }) as unknown as typeof window.matchMedia;
    history.replaceState(null, '', '/?analyse=1&av=spread&ayr=2005-2005');
    const { effectScope } = await import('vue');
    const { useSpreadMeasure } = await import('~/composables/useSpreadMeasure');
    const stores = { ...(await import('~/stores/spread')), ...(await import('~/stores/analyse')) };
    const scope = effectScope();
    const spread = scope.run(() => useSpreadMeasure())!;
    expect(spread.measure.value).toBe('cells');
    expect(spread.currentText.value).toBe('');

    const cells = {
      tiles: [],
      hexes: new Map([['a', hex('a', 2)]]),
      firstYears: new Map([['a', 2005]]),
      countsBefore: new Map(),
      countsByYear: new Map([[2005, new Map([['a', 1]])]]),
    };
    stores.$loadedSpreadCells.set(cells);
    stores.$spreadSummary.set({ cells, hasYearCounts: true, recordTiles: [] });
    expect(spread.currentText.value).toBe('About 1 new cell');
    const twoNew = new Map([...cells.firstYears, ['b', 2005]]);
    stores.$spreadSummary.set({ cells: { ...cells, firstYears: twoNew }, hasYearCounts: true, recordTiles: [] });
    expect(spread.currentText.value).toBe('About 2 new cells');
    expect([spread.valueText(1), spread.valueText(3)]).toEqual(['about 1 cell', 'about 3 cells']);

    stores.$spreadHeat.set(true);
    expect(spread.currentText.value).toBe('');
    stores.$spreadSpeciesTotals.set(new Map([[2005, 1]]));
    expect(spread.currentText.value).toBe('1 record');
    expect(spread.valueText(2)).toBe('2 records');
    expect(spread.heatKey.value).toBe('Records');

    stores.$analyseMeasure.set('group');
    stores.$spreadGroupCounts.set({
      byYear: new Map([[2005, new Map([['a', 4]])]]),
      totals: new Map([[2005, 4]]),
      level: 4,
    });
    expect(spread.currentText.value).toBe('25% of group records');
    stores.$analyseGroup.set({ key: 212, name: 'bird' });
    expect(spread.heatKey.value).toBe('Share of bird records');

    stores.$analyseMeasure.set('world');
    stores.$spreadWorldTotals.set(new Map([[2005, 2_000_000]]));
    expect(spread.currentText.value).toBe('0.5 per million records');
    expect(spread.heatKey.value).toBe('Per million records');
    scope.stop();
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

  it('draws the first-records bars for each year alone when asked', async () => {
    vi.resetModules();
    history.replaceState(null, '', '/?analyse=1&av=spread&ayr=2005-2005&asy=1');
    const { $spreadBars, $spreadSummary } = await import('~/stores/spread');
    $spreadSummary.set({ cells, hasYearCounts: true, recordTiles: [] });
    expect($spreadBars.get()).toEqual({ measure: 'cells', bars: [{ year: 2005, value: 1, fresh: 1 }] });
  });

  it('drops a baseline load that a newer one replaced', async () => {
    vi.resetModules();
    history.replaceState(null, '', '/?analyse=1&ak=5&av=spread&ayr=2000-2001&ash=1&ame=world');
    const { effectScope } = await import('vue');
    const { useSpreadBaselines } = await import('~/composables/useSpreadBaselines');
    const { $spreadWorldTotals } = await import('~/stores/spread');
    const { $analyseTaxon } = await import('~/stores/analyse');
    const scope = effectScope();
    scope.run(() => useSpreadBaselines());
    $analyseTaxon.set(6);
    await new Promise((resolve) => setTimeout(resolve));
    await new Promise((resolve) => setTimeout(resolve));
    expect($spreadWorldTotals.get()).not.toBeNull();
    scope.stop();
  });
});
