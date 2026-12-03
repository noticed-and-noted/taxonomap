// @vitest-environment jsdom
/** A Spread cell counted live for its tip: the tile's estimates swapped for counts over the cell. */
import type { SpreadCells } from '~/lib/analyse/spread';

const facetCalls = vi.hoisted(() => [] as Record<string, unknown>[]);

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
    stores.$spreadGroupCounts.set({ byYear: new Map([[2005, new Map([['cell', 1]])]]), totals: new Map() });
    const cell = (await stores.loadLiveSpreadCell('cell'))!;
    expect(stores.liveTipProperties(cell)).toEqual({ id: 'cell', share: 0.05 });
    expect(facetCalls.map((filter) => filter['taxonKey'])).toEqual([5, 212]);
  });

  it('is null for a cell Spread never loaded', async () => {
    const stores = await storesAt('?analyse=1&ak=5&av=spread&ayr=2005-2005');
    expect(await stores.loadLiveSpreadCell('elsewhere')).toBeNull();
  });
});
