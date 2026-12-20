/** "What's near me" data: the area filter and the species count per radius. */
import { isGraphql, predicateOf, stubNetwork } from './helpers/network';

const AREA = { lat: 51.5, lng: -0.12, radiusKm: 2 };

async function load() {
  vi.resetModules();
  return import('~/lib/near/data');
}

afterEach(() => vi.unstubAllGlobals());

describe('near data', () => {
  it('counts the species in a circle, optionally for one month', async () => {
    const calls = stubNetwork((url) =>
      isGraphql(url)
        ? { data: { occurrenceSearch: { documents: { total: 120 }, facet: {}, cardinality: { speciesKey: 42 } } } }
        : undefined,
    );
    const { speciesCountNear } = await load();
    await expect(speciesCountNear({ ...AREA, month: 5 }, new AbortController().signal)).resolves.toBe(42);
    const request = calls.find(isGraphql)!;
    expect(request.searchParams.get('variables')).toMatch(/"type":"within","geometry":"POLYGON\(\(/);
    expect(predicateOf(request)['month']).toEqual(['5']);
    expect(request.searchParams.get('query')).toContain('cardinality');
  });

  it('counts no species when GBIF gives no estimate', async () => {
    stubNetwork(() => ({ data: { occurrenceSearch: { documents: { total: 0 }, facet: {} } } }));
    const { speciesCountNear } = await load();
    await expect(speciesCountNear(AREA)).resolves.toBe(0);
  });

  it('counts no species when the answer has no distinct counts', async () => {
    vi.resetModules();
    vi.doMock('~/lib/gbif', async (importOriginal) => ({
      ...(await importOriginal<typeof import('~/lib/gbif')>()),
      namedOccurrenceFacets: async () => ({ count: 0, facets: {} }),
    }));
    const { speciesCountNear } = await import('~/lib/near/data');
    await expect(speciesCountNear(AREA)).resolves.toBe(0);
    vi.doUnmock('~/lib/gbif');
  });

  it('gives the circle as an occurrence filter for the records list', async () => {
    const { nearFilter } = await load();
    expect(nearFilter({ ...AREA, month: 5 })).toMatchObject({
      geometry: expect.stringMatching(/^POLYGON\(\(/),
      month: 5,
    });
  });
});
