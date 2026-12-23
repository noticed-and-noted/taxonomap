// @vitest-environment jsdom
/** Spread's stores: its years, the map it draws, the tiles shown and the heat map's baseline. */
import { openAddress } from './helpers/stores';

// One copy for the mocks and the tests, which resetting the modules would otherwise split in two.
const fake = await vi.hoisted(() => import('./helpers/spread'));
const { cellAt, gbif, hex, RECORD_TILE, stubSpreadTiles, TILE_CELLS } = fake;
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

describe('Spread on the map', () => {
  async function loadSpreadStores(search: string) {
    window.matchMedia = vi.fn().mockReturnValue({ matches: false }) as unknown as typeof window.matchMedia;
    await openAddress(`/${search}`);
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

  it('starts the years at the first cell of a species with more cells than a function takes arguments', async () => {
    const stores = await loadSpreadStores('?analyse=1&ak=1&av=spread&ayr=2000-2010');
    const firstYears = new Map([...Array(200_000).keys()].map((index) => [`cell-${index}`, 2004]));
    stores.$spreadSummary.set({ cells: { ...cells, firstYears }, recordTiles: [], hasYearCounts: true });
    expect(stores.$spreadRange.get()).toEqual([2004, 2010]);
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
    expect((await loadSpreadStores('?analyse=1&av=spread')).$spreadDrawsMap.get()).toBe(false);
  });

  it('forgets the year when Analyse is left', async () => {
    const stores = await loadSpreadStores('?analyse=1&ay=2005');
    stores.resetAnalyse();
    expect(stores.$analyseYear.get()).toBeNull();
  });
});

describe('showSpreadTiles', () => {
  async function storesWithSummary() {
    window.matchMedia = vi.fn().mockReturnValue({ matches: false }) as unknown as typeof window.matchMedia;
    await openAddress('/?analyse=1&ak=5&av=spread&ayr=2000-2001');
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

describe("the heat map's baseline", () => {
  const cells = {
    tiles: [],
    hexes: new Map([['a', hex('a', 2)]]),
    firstYears: new Map([['a', 2005]]),
    countsBefore: new Map(),
    countsByYear: new Map([[2005, new Map([['a', 2]])]]),
  };

  async function storesAt(search: string) {
    window.matchMedia = vi.fn().mockReturnValue({ matches: false }) as unknown as typeof window.matchMedia;
    await openAddress(`/${search}`);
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

describe('the first-records bars', () => {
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

  it('draws the first-records bars for each year alone when asked', async () => {
    await openAddress('/?analyse=1&av=spread&ayr=2005-2005&asy=1');
    const { $spreadBars, $spreadSummary } = await import('~/stores/spread');
    $spreadSummary.set({ cells, hasYearCounts: true, recordTiles: [] });
    expect($spreadBars.get()).toEqual({ measure: 'cells', bars: [{ year: 2005, value: 1, fresh: 1 }] });
  });
});
