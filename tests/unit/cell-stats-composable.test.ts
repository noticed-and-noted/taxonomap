// @vitest-environment jsdom
/** The Stats tab's loads: the cell, then its neighbours and the species not seen lately, each for the latest cell. */
import { effectScope, nextTick } from 'vue';
import type { CellStats, OccurrenceFilter } from '~/lib/gbif';

const mocks = vi.hoisted(() => ({
  cellStats: vi.fn(),
  neighbourStats: vi.fn(),
  speciesKeys: vi.fn(),
  lastRecordYears: vi.fn(),
}));

vi.mock('~/lib/gbif', async (original) => ({ ...(await original<typeof import('~/lib/gbif')>()), ...mocks }));
vi.mock('~/lib/species/groups', () => ({
  namedClasses: async (counts: { name: string }[]) =>
    counts.map(({ name }) => (name === '9' ? { name: 'Myxini', common: 'Hagfishes' } : { name: 'Insecta' })),
}));
vi.mock('~/lib/stats/speciesRows', () => ({
  speciesRows: async (species: { key: number; records: number }[]) =>
    species.map(({ key, records }) => ({ key, records, scientificName: `Species ${key}` })),
}));

/** A flat-topped hex around 0,0, so the cell has six neighbours. */
const RING = Array.from({ length: 6 }, (_unused, index): [number, number] => [
  Math.cos((Math.PI / 3) * index),
  Math.sin((Math.PI / 3) * index),
]);
const CELL = { ring: RING, wkt: 'POLYGON((0 0,1 0,1 1,0 0))', tileTotal: 9 };

const STATS: CellStats = {
  records: 1000,
  speciesCount: 3,
  recorders: 4,
  latestYear: 2026,
  species: [
    { key: 1, records: 900 },
    { key: 2, records: 99 },
    { key: 3, records: 1 },
  ],
  classes: [
    { key: 212, records: 600, species: 2 },
    { key: 216, records: 400, species: 1 },
    { key: 9, records: 1, species: 1 },
    { key: 8, records: 1, species: 1 },
  ],
  years: [],
  basisOfRecord: [],
};

/** A neighbouring cell where species 9 is common among the birds. */
const NEIGHBOUR = {
  records: 1000,
  speciesCount: 2,
  classes: [{ key: 212, records: 1000, species: [{ key: 9, records: 500 }] }],
};

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

async function setup() {
  vi.resetModules();
  const stores = { ...(await import('~/stores/explorer')), ...(await import('~/stores/map-messages')) };
  const { useCellStats } = await import('~/composables/useCellStats');
  stores.$selectedHex.set([0, 0, 0]);
  stores.$hexGeometry.set(CELL);
  const scope = effectScope();
  const cellStats = scope.run(() => useCellStats())!;
  return { stores, cellStats, stop: () => scope.stop() };
}

beforeEach(() => {
  mocks.cellStats.mockResolvedValue(STATS);
  mocks.neighbourStats.mockImplementation(async (filters: OccurrenceFilter[]) => filters.map(() => NEIGHBOUR));
  mocks.speciesKeys.mockResolvedValue(new Set([1]));
  mocks.lastRecordYears.mockResolvedValue(
    new Map([
      [2, 2001],
      [3, null],
    ]),
  );
});

describe('useCellStats', () => {
  it('loads the cell, then compares it with six neighbours and finds species not seen lately', async () => {
    const { cellStats, stop } = await setup();
    await settle();
    expect(cellStats.summary.value?.speciesCount).toBe(3);
    // A plain name first, then the tree's common name, then the scientific name.
    expect(cellStats.blocks.value.map((block) => block.label)).toEqual(['Birds', 'Insects', 'Hagfishes', 'Insecta']);
    expect(mocks.neighbourStats.mock.calls[0]![0]).toHaveLength(6);
    expect(cellStats.richer.value).toEqual({ count: 6, of: 6 });
    expect(cellStats.underRecorded.value).toEqual([{ key: 9, records: 0, scientificName: 'Species 9', expected: 300 }]);
    expect(cellStats.notSeen.value).toEqual([{ key: 2, records: 99, scientificName: 'Species 2', lastYear: 2001 }]);
    const thisYear = new Date().getFullYear();
    expect(mocks.speciesKeys.mock.calls[0]![0].year).toEqual([thisYear - 9, thisYear]);
    stop();
  });

  it('finds the species not seen again when the span changes', async () => {
    const { cellStats, stop } = await setup();
    await settle();
    cellStats.span.value = 20;
    await nextTick();
    await settle();
    const thisYear = new Date().getFullYear();
    expect(mocks.speciesKeys).toHaveBeenLastCalledWith(
      expect.objectContaining({ year: [thisYear - 19, thisYear] }),
      expect.anything(),
    );
    stop();
  });

  it('shows no comparison when no neighbour has records, and nothing while the cell is being found', async () => {
    mocks.neighbourStats.mockImplementation(async (filters: OccurrenceFilter[]) =>
      filters.map(() => ({ records: 0, speciesCount: 0, classes: [] })),
    );
    const { stores, cellStats, stop } = await setup();
    await settle();
    expect(cellStats.richer.value).toBeNull();
    stores.$hexGeometry.set(null);
    await nextTick();
    expect(cellStats.summary.value).toBeNull();
    stop();
  });

  it('compares with no neighbours when no cell is selected, and counts listed species without GBIF’s estimate', async () => {
    mocks.cellStats.mockResolvedValue({ ...STATS, speciesCount: null });
    const { stores, cellStats, stop } = await setup();
    await settle();
    expect(cellStats.richer.value).toEqual({ count: 6, of: 6 });
    stores.$selectedHex.set(null);
    stores.$hexGeometry.set(null);
    await nextTick();
    await settle();
    expect(mocks.neighbourStats).toHaveBeenLastCalledWith([], expect.anything());
    stop();
  });

  it('drops a cell’s answers once another cell is picked', async () => {
    let answerFirst: (stats: CellStats) => void = () => undefined;
    mocks.cellStats.mockImplementationOnce(() => new Promise((resolve) => (answerFirst = resolve)));
    const { stores, cellStats, stop } = await setup();
    stores.$hexGeometry.set({ ...CELL, wkt: 'POLYGON((5 5,6 5,6 6,5 5))' });
    await nextTick();
    await settle();
    answerFirst({ ...STATS, records: 1 });
    await settle();
    expect(cellStats.summary.value?.records).toBe(1000);
    stop();
  });

  it('shows the new cell’s species not seen lately after a cell change', async () => {
    const { stores, cellStats, stop } = await setup();
    stores.$hexGeometry.set({ ...CELL, wkt: 'POLYGON((5 5,6 5,6 6,5 5))' });
    await nextTick();
    await settle();
    expect(cellStats.notSeen.value).toHaveLength(1);
    stop();
  });
});
