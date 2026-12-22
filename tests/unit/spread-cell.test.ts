// @vitest-environment jsdom
/** A Spread cell counted live for its tip: the tile's estimates swapped for counts over the cell. */
import type { SpreadCells } from '~/lib/analyse/spread';

const facetCalls = vi.hoisted(() => [] as Record<string, unknown>[]);
/** Makes the next count fail, or wait for a promise. */
const countFailure = vi.hoisted(() => ({ next: false }));
const countDelay = vi.hoisted(() => ({ next: null as Promise<void> | null }));

/** Each taxon's records in the cell by year: the species 5 and its group 212. */
const CELL_YEARS: Record<number, { name: string; count: number }[]> = {
  5: [
    { name: '2004', count: 1 },
    { name: '2005', count: 2 },
  ],
  212: [{ name: '2005', count: 40 }],
};

vi.mock('~/lib/gbif', async (importOriginal) => ({
  ...(await importOriginal<typeof import('~/lib/gbif')>()),
  occurrenceFacets: async (filter: Record<string, unknown>) => {
    facetCalls.push(filter);
    if (countFailure.next) {
      countFailure.next = false;
      throw new Error('GBIF is down');
    }
    if (countDelay.next) {
      const delay = countDelay.next;
      countDelay.next = null;
      await delay;
    }
    return { count: 0, facets: { year: CELL_YEARS[filter['taxonKey'] as number] ?? [] } };
  },
}));

const OUTLINE: GeoJSON.Polygon = {
  type: 'Polygon',
  coordinates: [
    [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 0],
    ],
  ],
};

/** The tile's estimate: 9 records in 2005, far from the live count. */
const CELLS: SpreadCells = {
  tiles: [],
  hexes: new Map([['cell', { type: 'Feature', properties: { id: 'cell', total: 9, home: true }, geometry: OUTLINE }]]),
  firstYears: new Map([['cell', 2005]]),
  countsBefore: new Map(),
  countsByYear: new Map([[2005, new Map([['cell', 9]])]]),
};

async function storesAt(search: string) {
  // The last stores may still have a URL write pending, which would land on this address as the fresh stores load.
  (await import('~/stores/url-sync')).__resetUrlSync();
  vi.resetModules();
  facetCalls.length = 0;
  window.matchMedia = vi.fn().mockReturnValue({ matches: false }) as unknown as typeof window.matchMedia;
  history.replaceState(null, '', `/${search}`);
  const stores = { ...(await import('~/stores/spread')), ...(await import('~/stores/analyse')) };
  stores.$loadedSpreadCells.set(CELLS);
  return { ...stores, ...(await import('~/stores/spread-cell')) };
}

describe('a live Spread cell', () => {
  it('says the first year from live counts, or that the cell never reaches the minimum', async () => {
    const stores = await storesAt('?analyse=1&ak=5&av=spread&ayr=2005-2005');
    const cell = (await stores.loadLiveSpreadCell('cell'))!;
    expect(stores.liveTipProperties(cell)).toEqual({ firstYear: 2005 });
    expect(stores.liveChange(cell)).toBe(2);
    stores.$analyseMinRecords.set(5);
    expect(stores.liveTipProperties((await stores.loadLiveSpreadCell('cell'))!)).toEqual({ firstYear: null });
  });

  it("shares the cell's records with its group's records there, counted live too", async () => {
    const stores = await storesAt('?analyse=1&ak=5&av=spread&ayr=2005-2005&ash=1&ame=group');
    stores.$analyseGroup.set({ key: 212, name: 'bird' });
    stores.$spreadGroupCounts.set({ byYear: new Map([[2005, new Map([['cell', 1]])]]), totals: new Map(), level: 4 });
    const cell = (await stores.loadLiveSpreadCell('cell'))!;
    expect(stores.liveTipProperties(cell)).toEqual({ id: 'cell', share: 0.05 });
    expect(facetCalls.map((filter) => filter['taxonKey'])).toEqual([5, 212]);
  });

  it('keeps the map’s share when the group isn’t known, so its counts can’t be fetched', async () => {
    const stores = await storesAt('?analyse=1&ak=5&av=spread&ayr=2005-2005&ash=1&ame=group');
    stores.$spreadGroupCounts.set({ byYear: new Map([[2005, new Map([['cell', 1]])]]), totals: new Map(), level: 4 });
    const cell = (await stores.loadLiveSpreadCell('cell'))!;
    expect(cell.baseline?.at(2005, 'cell')).toBe(1);
    expect(facetCalls.map((filter) => filter['taxonKey'])).toEqual([5]);
  });

  it('gives plain records where the baseline has none, and none in a year without records', async () => {
    const stores = await storesAt('?analyse=1&ak=5&av=spread&ayr=2005-2005&ash=1&ame=group');
    stores.$analyseGroup.set({ key: 212, name: 'bird' });
    stores.$spreadGroupCounts.set({ byYear: new Map(), totals: new Map(), level: 4 });
    // The group's live count in the cell is 40 in 2005 only: in 2004 there is nothing to divide by.
    stores.$analyseYears.set([2004, 2005]);
    stores.$analyseYear.set(2004);
    stores.$spreadYearOnly.set(true);
    stores.$loadedSpreadCells.set({ ...CELLS, countsByYear: new Map([[2004, new Map()], ...CELLS.countsByYear]) });
    const cell = (await stores.loadLiveSpreadCell('cell'))!;
    expect(stores.liveTipProperties(cell)).toEqual({ id: 'cell', total: 1 });
    stores.$analyseYears.set([2003, 2005]);
    stores.$analyseYear.set(2003);
    expect(stores.liveTipProperties(cell)).toEqual({ total: 0 });
  });

  it('asks once for a cell asked about twice at the same time', async () => {
    const stores = await storesAt('?analyse=1&ak=5&av=spread&ayr=2005-2005');
    await Promise.all([stores.loadLiveSpreadCell('cell'), stores.loadLiveSpreadCell('cell')]);
    expect(facetCalls).toHaveLength(1);
  });

  it('is null for a cell Spread never loaded', async () => {
    const stores = await storesAt('?analyse=1&ak=5&av=spread&ayr=2005-2005');
    expect(await stores.loadLiveSpreadCell('elsewhere')).toBeNull();
  });
});

describe('the hovered Spread cell’s counter', () => {
  afterEach(() => vi.useRealTimers());

  it('counts the cell the pointer rests on, once, and not one it has left', async () => {
    const stores = await storesAt('?analyse=1&ak=5&av=spread&ayr=2005-2005');
    vi.useFakeTimers();
    const onCell = vi.fn();
    const counter = stores.createSpreadCellCounter(onCell);
    counter.hover('elsewhere');
    counter.hover('cell');
    counter.hover('cell');
    await vi.runAllTimersAsync();
    expect(onCell.mock.calls.map(([cell]) => cell.id)).toEqual(['cell']);
    expect(facetCalls).toHaveLength(1);

    counter.hover('elsewhere');
    counter.cancel();
    await vi.runAllTimersAsync();
    expect(onCell).toHaveBeenCalledOnce();
  });

  it('keeps the estimate up when the count fails, and drops a count that lands once the pointer has moved', async () => {
    const stores = await storesAt('?analyse=1&ak=5&av=spread&ayr=2005-2005');
    vi.useFakeTimers();
    const onCell = vi.fn();
    const counter = stores.createSpreadCellCounter(onCell);
    countFailure.next = true;
    counter.hover('cell');
    await vi.runAllTimersAsync();
    expect(onCell).not.toHaveBeenCalled();

    let land: () => void = () => {};
    countDelay.next = new Promise<void>((resolve) => (land = resolve));
    stores.$analyseTaxon.set(6);
    counter.hover('cell2');
    counter.hover('cell');
    await vi.advanceTimersByTimeAsync(1000);
    counter.cancel();
    land();
    await vi.runAllTimersAsync();
    expect(onCell).not.toHaveBeenCalled();
  });
});
