// @vitest-environment jsdom
/** Analyse's Spread: first years per place, yearly arrivals, the cells drawn, and loading them year by year. */
import type { Hex } from '~/lib/map/occGrid';

const gbif = vi.hoisted(() => ({
  tileStatus: 200,
  countryYears: new Map<string, { count: number; years: Map<number, number> }>(),
  tileYears: [] as string[],
  yearFacets: null as { name: string; count: number }[] | null,
  facetFilters: [] as unknown[],
}));

/** A cell with a total, its id standing for its place. */
function hex(id: string, total: number, home = true): Hex {
  return {
    type: 'Feature',
    properties: { id, total, home },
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

/** Cells per year in the fake world tiles: "a" arrives slowly, "b" before the range, "c" never reaches two. */
const TILE_CELLS: Record<string, Hex[]> = {
  '1500,1999': [hex('b', 5)],
  '2000': [hex('a', 1), hex('c', 1)],
  '2001': [hex('a', 1), hex('a', 9, false)],
};

vi.mock('~/lib/map/hexDecoder', () => ({
  decodeOffThread: async (data: ArrayBuffer) => TILE_CELLS[new TextDecoder().decode(data)] ?? [],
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

beforeEach(() => {
  // Spread keeps the tiles it loads: each test starts with none.
  vi.resetModules();
  gbif.tileStatus = 200;
  gbif.tileYears = [];
  vi.stubGlobal('fetch', async (url: string) => {
    const year = new URL(url).searchParams.get('year')!;
    gbif.tileYears.push(year);
    return new Response(gbif.tileStatus === 200 ? year : null, { status: gbif.tileStatus });
  });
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
    const cells = { hexes: new Map(), firstYears: new Map([['slow', 2001]]), countsBefore: new Map(), countsByYear };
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
    const { heatCollection, speciesBaseline } = await import('~/lib/analyse/spread');
    const shares = heatCollection(cells, 2001, true, speciesBaseline(cells)).features.map(
      (feature) => feature.properties,
    );
    expect(shares).toEqual([
      { id: 'a', speciesShare: 0.75 },
      { id: 'b', speciesShare: 0.25 },
    ]);
  });
});

describe("Spread's bars", () => {
  const cells = {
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
    const { yearlyHeat } = await import('~/lib/analyse/spread');
    const values = (isYearOnly: boolean) => yearlyHeat(cells, [2000, 2001], isYearOnly, null).map((bar) => bar.value);
    expect(values(false)).toEqual([8, 12]);
    expect(values(true)).toEqual([2, 4]);
  });

  it('shares the records with the baseline from the range on', async () => {
    const { yearlyHeat } = await import('~/lib/analyse/spread');
    const group = { property: 'share' as const, at: () => 0, totalAt: (year: number) => (year === 2000 ? 10 : 30) };
    expect(yearlyHeat(cells, [2001, 2001], false, group)).toEqual([{ year: 2001, value: 0.15, fresh: 0 }]);
  });
});

describe('loading the spread', () => {
  it('asks for a world tile before the range and one per year, and dates the cells', async () => {
    const { loadSpreadCells } = await import('~/lib/analyse/spread');
    const cells = await loadSpreadCells({ taxonKey: 5 }, [2000, 2001], new AbortController().signal);
    expect(gbif.tileYears.sort()).toEqual(['1500,1999', '2000', '2001']);
    expect(Object.fromEntries(cells.firstYears)).toEqual({ b: 1999, a: 2001 });
    expect([...cells.hexes.keys()].sort()).toEqual(['a', 'b', 'c']);
  });

  it('asks GBIF for each tile once, empty ones included', async () => {
    const { loadSpreadCells } = await import('~/lib/analyse/spread');
    await loadSpreadCells({ taxonKey: 5 }, [2000, 2001], new AbortController().signal);
    gbif.tileStatus = 404;
    await loadSpreadCells({ taxonKey: 6 }, [2000, 2000], new AbortController().signal);
    gbif.tileYears = [];
    await loadSpreadCells({ taxonKey: 5 }, [2000, 2001], new AbortController().signal);
    await loadSpreadCells({ taxonKey: 6 }, [2000, 2000], new AbortController().signal);
    expect(gbif.tileYears).toEqual([]);
  });

  it('treats a missing tile as no records', async () => {
    gbif.tileStatus = 404;
    const { loadSpreadCells } = await import('~/lib/analyse/spread');
    const cells = await loadSpreadCells({ taxonKey: 5 }, [2000, 2000], new AbortController().signal);
    expect(cells.firstYears.size).toBe(0);
  });

  it('treats an ad hoc tile’s empty-tile 400 as no records', async () => {
    vi.stubGlobal('fetch', async () => new Response('Tile is missing the expected layer: occurrence', { status: 400 }));
    const { loadSpreadCells } = await import('~/lib/analyse/spread');
    const cells = await loadSpreadCells({ taxonKey: 5 }, [2000, 2001], new AbortController().signal);
    expect(cells.firstYears.size).toBe(0);
  });

  it('fails on a GBIF error, marking GBIF as struggling when it is overloaded', async () => {
    const { loadSpreadCells } = await import('~/lib/analyse/spread');
    const { $gbifStale } = await import('~/lib/gbif');
    $gbifStale.set(false);
    gbif.tileStatus = 400;
    await expect(loadSpreadCells({}, [2000, 2000], new AbortController().signal)).rejects.toThrow('400');
    expect($gbifStale.get()).toBe(false);
    gbif.tileStatus = 503;
    await expect(loadSpreadCells({}, [2000, 2000], new AbortController().signal)).rejects.toThrow('503');
    expect($gbifStale.get()).toBe(true);
    gbif.tileStatus = 429;
    await expect(loadSpreadCells({}, [2000, 2000], new AbortController().signal)).rejects.toThrow('429');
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
    const stores = await loadSpreadStores('?analyse=1&av=spread&ay=2005');
    expect(stores.$spreadMap.get()).toBeNull();
    stores.$loadedSpreadCells.set(cells);
    expect(stores.$spreadMap.get()?.features).toHaveLength(1);
    // In a later year the cell is still drawn, as recorded before it.
    stores.$analyseYear.set(2006);
    expect(stores.$spreadMap.get()?.features[0]?.properties).toMatchObject({ state: 'before' });
    stores.$analyseView.set('migration');
    expect(stores.$spreadMap.get()).toBeNull();
  });

  it('draws a heat map in place of the first records when asked', async () => {
    const stores = await loadSpreadStores('?analyse=1&av=spread&ayr=2001-2010&ash=1');
    stores.$loadedSpreadCells.set(cells);
    expect(stores.$spreadMap.get()?.features[0]?.properties).toEqual({ id: 'a', total: 2 });
    expect(stores.$spreadHeatShowing.get()).toBe(true);
  });

  it('draws the first-records bars whatever measure the heat map keeps', async () => {
    const stores = await loadSpreadStores('?analyse=1&av=spread&ayr=2001-2010&asa=group');
    stores.$loadedSpreadCells.set(cells);
    expect(stores.$spreadBars.get()?.measure).toBe('cells');
  });

  it('starts at the first year a cell appears, leaving off empty years before it', async () => {
    const stores = await loadSpreadStores('?analyse=1&av=spread&ayr=1990-2010&ay=1995');
    expect(stores.$spreadRange.get()).toEqual([1990, 2010]);
    stores.$loadedSpreadCells.set(cells);
    expect(stores.$spreadRange.get()).toEqual([2005, 2010]);
    expect(stores.$spreadYear.get()).toBe(2005);
    // A cell recorded before the range means Spread starts with the range.
    stores.$loadedSpreadCells.set({ ...cells, firstYears: new Map([['a', 1989]]) });
    expect(stores.$spreadRange.get()).toEqual([1990, 2010]);
    // A cell later than the range still leaves the last year to show.
    stores.$loadedSpreadCells.set({ ...cells, firstYears: new Map([['a', 2020]]) });
    expect(stores.$spreadRange.get()).toEqual([2010, 2010]);
  });

  it('forgets the year when Analyse is left', async () => {
    const stores = await loadSpreadStores('?analyse=1&ay=2005');
    stores.resetAnalyse();
    expect(stores.$analyseYear.get()).toBeNull();
  });
});

describe('useSpreadCells', () => {
  const flush = () => new Promise((resolve) => setTimeout(resolve));

  it('loads the cells while Spread shows a species, and clears them otherwise', async () => {
    vi.resetModules();
    window.matchMedia = vi.fn().mockReturnValue({ matches: false }) as unknown as typeof window.matchMedia;
    history.replaceState(null, '', '/?analyse=1&ak=5&av=spread&ayr=2000-2001');
    const { effectScope } = await import('vue');
    const { useSpreadCells } = await import('~/composables/useSpreadCells');
    const { $spreadCells } = await import('~/stores/spread');
    const { $analyseView } = await import('~/stores/analyse');

    const scope = effectScope();
    const load = scope.run(() => useSpreadCells())!;
    expect(load.loading.value).toBe(true);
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

describe('allRecordsByYear', () => {
  it("counts every species' records each year, keeping the filter's other conditions", async () => {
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
    expect(gbif.facetFilters.at(-1)).toEqual({ maxUncertaintyM: 100, year: [2004, 2005] });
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
  it("totals each cell's records in each year of the range", async () => {
    const { loadCountsByYear } = await import('~/lib/analyse/spread');
    const counts = await loadCountsByYear({ taxonKey: 212 }, [2000, 2001], new AbortController().signal);
    expect([...counts.keys()]).toEqual([2000, 2001]);
    expect(Object.fromEntries(counts.get(2000)!)).toEqual({ a: 1, c: 1 });
  });
});

describe("the heat map's baseline", () => {
  const cells = {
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
    const stores = await storesAt('?analyse=1&av=spread&ayr=2005-2005&ash=1&ame=species');
    expect(stores.$spreadHeatBaseline.get()).toBeUndefined();
    stores.$loadedSpreadCells.set(cells);
    expect(stores.$spreadHeatBaseline.get()?.property).toBe('speciesShare');
    expect(stores.$spreadBars.get()?.measure).toBe('records');
  });

  it("shares with the group's records per cell, once they load", async () => {
    const stores = await storesAt('?analyse=1&av=spread&ayr=2005-2005&ash=1&ame=group');
    stores.$loadedSpreadCells.set(cells);
    expect(stores.$spreadMap.get()?.features).toEqual([]);
    expect(stores.$spreadBars.get()).toBeNull();
    stores.$spreadGroupCounts.set(new Map([[2005, new Map([['a', 8]])]]));
    const baseline = stores.$spreadHeatBaseline.get()!;
    expect([baseline.at(2005, 'a'), baseline.at(2006, 'a'), baseline.totalAt(2005), baseline.totalAt(2006)]).toEqual([
      8, 0, 8, 0,
    ]);
    expect(stores.$spreadBars.get()?.measure).toBe('share');
  });

  it("gives records per million of every species' that year, once they load", async () => {
    const stores = await storesAt('?analyse=1&av=spread&ayr=2005-2005&ash=1&ame=world');
    stores.$loadedSpreadCells.set(cells);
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
    scope.run(() => useSpreadBaselines());
    return { scope, ...(await import('~/stores/spread')), ...(await import('~/stores/analyse')) };
  }

  it("loads every species' records each year only for the per-million heat map", async () => {
    gbif.yearFacets = [{ name: '2000', count: 90 }];
    const stores = await scopeAt('?analyse=1&ak=5&av=spread&ayr=2000-2001&ash=1&ame=world');
    await flush();
    expect(Object.fromEntries(stores.$spreadWorldTotals.get()!)).toEqual({ 2000: 90 });
    expect(stores.$spreadGroupCounts.get()).toBeNull();
    stores.$spreadHeat.set(false);
    await flush();
    expect(stores.$spreadWorldTotals.get()).toBeNull();
    stores.$spreadHeat.set(true);
    stores.$analyseView.set('migration');
    await flush();
    expect(stores.$spreadWorldTotals.get()).toBeNull();
    stores.scope.stop();
    gbif.yearFacets = null;
  });

  it("loads the group's records per cell once the group is known", async () => {
    const stores = await scopeAt('?analyse=1&ak=5&av=spread&ayr=2000-2001&ash=1&ame=group');
    await flush();
    expect(stores.$spreadGroupCounts.get()).toBeNull();
    stores.$analyseGroup.set({ key: 212, name: 'bird' });
    await flush();
    await flush();
    expect([...stores.$spreadGroupCounts.get()!.keys()]).toEqual([2000, 2001]);
    stores.scope.stop();
    expect(stores.$spreadGroupCounts.get()).toBeNull();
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

    stores.$loadedSpreadCells.set({
      hexes: new Map([['a', hex('a', 2)]]),
      firstYears: new Map([['a', 2005]]),
      countsBefore: new Map(),
      countsByYear: new Map([[2005, new Map([['a', 1]])]]),
    });
    expect(spread.currentText.value).toBe('+1 new cells');
    expect([spread.valueText(1), spread.valueText(3)]).toEqual(['1 cell', '3 cells']);

    stores.$spreadHeat.set(true);
    expect(spread.currentText.value).toBe('1 record');
    expect(spread.valueText(2)).toBe('2 records');
    expect(spread.heatKey.value).toBe('Records');

    stores.$analyseMeasure.set('group');
    stores.$spreadGroupCounts.set(new Map([[2005, new Map([['a', 4]])]]));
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
    const { heatCollection, speciesBaseline } = await import('~/lib/analyse/spread');
    expect(heatCollection(cells, 2006, true).features).toEqual([]);
    const sparse = {
      property: 'share' as const,
      at: (_year: number, id: string) => (id === 'a' ? 4 : 0),
      totalAt: () => 4,
    };
    expect(heatCollection(cells, 2005, true, sparse).features.map((feature) => feature.properties)).toEqual([
      { id: 'a', share: 0.5 },
    ]);
    expect(speciesBaseline(cells).totalAt(1990)).toBe(0);
  });

  it('draws the first-records bars for each year alone when asked', async () => {
    vi.resetModules();
    history.replaceState(null, '', '/?analyse=1&av=spread&ayr=2005-2005&asy=1');
    const { $spreadBars, $loadedSpreadCells } = await import('~/stores/spread');
    $loadedSpreadCells.set(cells);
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
