import { yearTrend } from '~/lib/yearTrend';

const facetCalls = vi.hoisted(() => [] as unknown[]);

vi.mock('~/lib/gbif', async (original) => ({
  ...(await original<typeof import('~/lib/gbif')>()),
  namedOccurrenceFacets: async (filter: { eventDate: string }) => {
    facetCalls.push(filter.eventDate);
    const isRecentYear = filter.eventDate.startsWith('2025-12-19');
    return { count: isRecentYear ? 120 : 100, facets: {}, distinct: { speciesKey: isRecentYear ? 8 : 10 } };
  },
}));

describe('yearTrend', () => {
  it('compares the last 12 months with the 12 before, ignoring the filter’s own dates', async () => {
    const trend = await yearTrend({ year: [1990, 2000] }, new AbortController().signal, new Date(2026, 11, 19));
    expect(trend).toEqual({ records: 20, species: -2 });
    expect(facetCalls).toEqual(['2025-12-19,2026-12-19', '2024-12-19,2025-12-19']);
  });
});
