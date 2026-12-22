// @vitest-environment jsdom
/** Records by year, for Spread's bars and what they are compared with. */
import { allRecordsByYear, mappedRecordsByYear } from '~/lib/analyse/years';

// One copy for the mocks and the tests, which resetting the modules would otherwise split in two.
const fake = await vi.hoisted(() => import('./helpers/spread'));
const { gbif, stubSpreadTiles } = fake;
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

describe('allRecordsByYear', () => {
  it("counts every species' mapped records each year, keeping the filter's other conditions", async () => {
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
