import { yearTrend } from '~/lib/yearTrend';

const yearsCounted = vi.hoisted(() => [] as unknown[]);

vi.mock('~/lib/gbif', async (original) => ({
  ...(await original<typeof import('~/lib/gbif')>()),
  namedOccurrenceFacets: async (filter: { year: [number, number]; country?: string }) => {
    yearsCounted.push(filter.year);
    // GBIF leaves out the species count where it has none to give.
    if (filter.country === 'ZZ') return { count: 0, facets: {} };
    const isLatest = filter.year[0] === 2025;
    return { count: isLatest ? 120 : 100, facets: {}, distinct: { speciesKey: isLatest ? 8 : 10 } };
  },
}));

const DECEMBER_2026 = new Date(2026, 11, 19);

describe('yearTrend', () => {
  beforeEach(() => {
    yearsCounted.length = 0;
  });

  it('compares the last complete year with the one before', async () => {
    const trend = await yearTrend({ country: 'GB' }, new AbortController().signal, DECEMBER_2026);
    expect(trend).toEqual({ year: 2025, records: 20, species: -2 });
    expect(yearsCounted).toEqual([
      [2025, 2025],
      [2024, 2024],
    ]);
  });

  it('counts no species where GBIF gives no species count', async () => {
    const trend = await yearTrend({ country: 'ZZ' }, new AbortController().signal, DECEMBER_2026);
    expect(trend).toEqual({ year: 2025, records: 0, species: 0 });
  });

  it.each([{ year: [1990, 2000] as [number, number] }, { eventDate: '2020-01-01,2020-02-01' }, { months: [4] }])(
    'gives none, and asks nothing, for a filter with its own dates: %o',
    async (filter) => {
      expect(await yearTrend(filter, new AbortController().signal, DECEMBER_2026)).toBeNull();
      expect(yearsCounted).toEqual([]);
    },
  );
});
