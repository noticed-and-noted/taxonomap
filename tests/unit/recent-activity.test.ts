/** An area's newest record and year-on-year trend, each left out rather than failing the other. */
import { recentActivity } from '~/lib/recentActivity';

const gbif = vi.hoisted(() => ({ isDown: false }));

vi.mock('~/lib/gbif', async (original) => ({
  ...(await original<typeof import('~/lib/gbif')>()),
  searchOccurrencesByDate: async () => {
    if (gbif.isDown) throw new Error('GBIF is down');
    return { results: [{ key: 7, eventDate: '2026-12-01' }], count: 1 };
  },
  namedOccurrenceFacets: async () => {
    if (gbif.isDown) throw new Error('GBIF is down');
    return { count: 10, facets: {}, distinct: { speciesKey: 3 } };
  },
}));

afterEach(() => {
  gbif.isDown = false;
});

describe('recentActivity', () => {
  it('gives the newest record and the trend', async () => {
    const activity = await recentActivity({ country: 'GB' }, new AbortController().signal);

    expect(activity.newest).toMatchObject({ key: 7 });
    expect(activity.trend).toMatchObject({ records: 0, species: 0 });
  });

  it('leaves out what GBIF could not answer instead of throwing', async () => {
    gbif.isDown = true;

    const activity = await recentActivity({ country: 'GB' }, new AbortController().signal);

    expect(activity).toEqual({ newest: null, trend: null });
  });
});
