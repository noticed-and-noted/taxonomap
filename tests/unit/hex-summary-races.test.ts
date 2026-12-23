// @vitest-environment jsdom
/** The cell panel's data when answers arrive out of order: only the latest cell and page ever show. */
import { effectScope, nextTick } from 'vue';
import type { SpeciesRow } from '~/lib/species/groups';

const calls = vi.hoisted(() => ({
  facets: [] as ((value: unknown) => void)[],
  /** The year trend's two counts, asked for alongside each cell's facets. */
  yearCounts: [] as ((value: unknown) => void)[],
  topSpecies: [] as ((value: unknown) => void)[],
  topSpeciesFilters: [] as unknown[],
}));

const FACETS = { count: 9, facets: { month: [], classKey: [], speciesKey: [] }, distinct: { speciesKey: 21 } };
const fullPage = (key: number): SpeciesRow[] =>
  Array.from({ length: 20 }, (_unused, index) => ({
    key: key + index,
    scientificName: `Species ${index}`,
    records: 1,
  }));
const rowsOf = (key: number): SpeciesRow[] => [{ key, scientificName: `Species ${key}`, records: 1 }];

vi.mock('~/lib/gbif', async (original) => ({
  ...(await original<typeof import('~/lib/gbif')>()),
  namedOccurrenceFacets: ({ year }: { year?: unknown }) =>
    new Promise((resolve) => (year ? calls.yearCounts : calls.facets).push(resolve)),
  searchOccurrencesByDate: async () => ({ results: [] }),
}));

vi.mock('~/lib/species/groups', () => ({
  topSpecies: (filter: unknown) => {
    calls.topSpeciesFilters.push(filter);
    return new Promise((resolve) => calls.topSpecies.push(resolve));
  },
  namedClasses: async () => [],
}));

vi.mock('~/lib/data/load', () => ({ loadSnapshot: async () => null }));
vi.mock('~/lib/data/name-index', () => ({ loadNameIndex: async () => null }));

const CELL = { ring: [] as [number, number][], wkt: 'POLYGON((0 0,1 0,1 1,0 0))', level: 5, tileTotal: 9 };
const OTHER_CELL = { ...CELL, wkt: 'POLYGON((5 5,6 5,6 6,5 5))' };

async function setup() {
  vi.resetModules();
  calls.facets = [];
  calls.yearCounts = [];
  calls.topSpecies = [];
  calls.topSpeciesFilters = [];
  const explorer = { ...(await import('~/stores/explorer')), ...(await import('~/stores/map-messages')) };
  const { useHexSummary } = await import('~/composables/useHexSummary');
  explorer.$hexGeometry.set(null);
  // A cell is selected but not yet found, so nothing loads until a test sets its geometry.
  explorer.$selectedHex.set([0.5, 0.5, 0]);
  const scope = effectScope();
  const summary = scope.run(() => useHexSummary())!;
  return { explorer, summary, stop: () => scope.stop() };
}

/** Lets pending promise callbacks run. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('useHexSummary races', () => {
  it('drops a cell’s counts and lists once another cell is picked', async () => {
    const { explorer, summary, stop } = await setup();
    explorer.$hexGeometry.set(CELL);
    await vi.waitFor(() => expect(calls.facets).toHaveLength(1));
    // A reload supersedes the run before its counts land.
    calls.facets[0]!(FACETS);
    void summary.reload();
    await settle();
    expect(summary.count.value).toBeNull();

    // This time the counts land, and the lists are superseded instead.
    calls.facets[1]!(FACETS);
    await vi.waitFor(() => expect(calls.topSpecies).toHaveLength(1));
    expect(summary.count.value).toBe(9);
    calls.topSpecies[0]!(rowsOf(1));
    explorer.$hexGeometry.set(OTHER_CELL);
    await nextTick();
    await settle();
    expect(summary.species.value).toEqual([]);
    stop();
  });

  it('ignores "more species" with no cell, and drops a page once another cell is picked', async () => {
    const { explorer, summary, stop } = await setup();
    await summary.loadMoreSpecies();
    expect(calls.topSpecies).toHaveLength(0);

    explorer.$hexGeometry.set(CELL);
    await vi.waitFor(() => expect(calls.facets).toHaveLength(1));
    calls.facets[0]!(FACETS);
    await vi.waitFor(() => expect(calls.topSpecies).toHaveLength(1));
    calls.topSpecies[0]!(fullPage(1));
    await vi.waitFor(() => expect(summary.species.value).toHaveLength(20));

    // The next page is still loading when another cell is picked.
    const more = summary.loadMoreSpecies();
    expect(calls.topSpecies).toHaveLength(2);
    explorer.$hexGeometry.set(OTHER_CELL);
    await nextTick();
    calls.topSpecies[1]!(fullPage(100));
    await more;
    expect(summary.species.value).toEqual([]);
    stop();
  });

  it('lists a picked group’s species afresh, but not with no area or while the area loads', async () => {
    const { explorer, summary, stop } = await setup();
    summary.group.value = 3;
    await nextTick();
    expect(calls.topSpecies).toHaveLength(0);

    explorer.$hexGeometry.set(CELL);
    await vi.waitFor(() => expect(calls.facets).toHaveLength(1));
    summary.group.value = 4;
    await nextTick();
    expect(calls.topSpecies).toHaveLength(0);

    // GBIF gives no species count this time, and the cell has no dated record.
    calls.facets[0]!({ ...FACETS, distinct: undefined });
    await vi.waitFor(() => expect(calls.topSpecies).toHaveLength(1));
    expect(summary.speciesTotal.value).toBeNull();
    calls.topSpecies[0]!(rowsOf(1));
    await vi.waitFor(() => expect(summary.species.value).toHaveLength(1));
    calls.yearCounts[0]!(FACETS);
    calls.yearCounts[1]!(FACETS);
    await vi.waitFor(() =>
      expect(summary.recent.value).toMatchObject({ newest: null, trend: { records: 0, species: 0 } }),
    );

    summary.group.value = 7;
    await nextTick();
    expect(calls.topSpeciesFilters.at(-1)).toMatchObject({ classKey: 7 });
    expect(summary.species.value).toEqual([]);
    stop();
  });

  it('drops a cell’s latest record and trend once another cell is picked', async () => {
    const { explorer, summary, stop } = await setup();
    explorer.$hexGeometry.set(CELL);
    await vi.waitFor(() => expect(calls.facets).toHaveLength(1));
    // Asked for alongside the cell's facets, which haven't landed yet.
    await vi.waitFor(() => expect(calls.yearCounts).toHaveLength(2));
    explorer.$hexGeometry.set(OTHER_CELL);
    await nextTick();
    calls.yearCounts[0]!(FACETS);
    calls.yearCounts[1]!(FACETS);
    await settle();
    expect(summary.recent.value).toBeUndefined();
    stop();
  });
});
