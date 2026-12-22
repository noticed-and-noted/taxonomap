// @vitest-environment jsdom
/** The composables that load Spread's cells and baselines, and word its bars. */
import { openAddress } from './helpers/stores';

// One copy for the mocks and the tests, which resetting the modules would otherwise split in two.
const fake = await vi.hoisted(() => import('./helpers/spread'));
const { COMMON_TAXON, gbif, hex, RECORD_TILE, stubSpreadTiles } = fake;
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

describe('useSpreadCells', () => {
  const flush = () => new Promise((resolve) => setTimeout(resolve));

  it('loads the cells the map shows while Spread shows a species, and clears them otherwise', async () => {
    window.matchMedia = vi.fn().mockReturnValue({ matches: false }) as unknown as typeof window.matchMedia;
    await openAddress('/?analyse=1&ak=5&av=spread&ayr=2000-2001');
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
    window.matchMedia = vi.fn().mockReturnValue({ matches: false }) as unknown as typeof window.matchMedia;
    await openAddress('/?analyse=1&ak=5&av=spread&ayr=2000-2001');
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

  it('drops a load that a newer one replaced, even when it lands last', async () => {
    let release = () => {};
    gbif.held.set(5, new Promise((resolve) => (release = resolve)));
    window.matchMedia = vi.fn().mockReturnValue({ matches: false }) as unknown as typeof window.matchMedia;
    await openAddress('/?analyse=1&ak=5&av=spread&ayr=2000-2001');
    const { effectScope } = await import('vue');
    const { useSpreadCells } = await import('~/composables/useSpreadCells');
    const { $spreadSummary } = await import('~/stores/spread');
    const { $analyseTaxon } = await import('~/stores/analyse');
    const scope = effectScope();
    scope.run(() => useSpreadCells());
    $analyseTaxon.set(Number(COMMON_TAXON));
    const newerYears = { w10: 1999, w14: 2000, w30: 2001, w60: 2001 };
    const shownYears = () => Object.fromEntries($spreadSummary.get()?.cells.firstYears ?? []);
    await vi.waitFor(() => expect(shownYears()).toEqual(newerYears));
    release();
    await flush();
    expect(shownYears()).toEqual(newerYears);
    scope.stop();
  });
});

describe('useSpreadBaselines', () => {
  const flush = () => new Promise((resolve) => setTimeout(resolve));

  async function scopeAt(search: string) {
    window.matchMedia = vi.fn().mockReturnValue({ matches: false }) as unknown as typeof window.matchMedia;
    await openAddress(`/${search}`);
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

  it('drops a baseline load that a newer one replaced, even when it lands last', async () => {
    let release = () => {};
    gbif.held.set(5, new Promise((resolve) => (release = resolve)));
    gbif.yearFacets = [{ name: '2000', count: 90 }];
    const stores = await scopeAt('?analyse=1&ak=5&av=spread&ayr=2000-2001&ash=1');
    await flush();
    gbif.yearFacets = [{ name: '2001', count: 12 }];
    stores.$analyseTaxon.set(6);
    const shownTotals = () => Object.fromEntries(stores.$spreadSpeciesTotals.get() ?? []);
    await vi.waitFor(() => expect(shownTotals()).toEqual({ 2001: 12 }));
    release();
    await flush();
    expect(shownTotals()).toEqual({ 2001: 12 });
    stores.scope.stop();
  });
});

describe('useSpreadMeasure', () => {
  it("says the picked year's bar in the words of the map's settings", async () => {
    window.matchMedia = vi.fn().mockReturnValue({ matches: false }) as unknown as typeof window.matchMedia;
    await openAddress('/?analyse=1&av=spread&ayr=2005-2005');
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
