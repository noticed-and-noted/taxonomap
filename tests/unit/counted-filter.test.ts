// @vitest-environment jsdom
/** Which records the filter options are counted in: the ones the mode lists. */
import { nearFilter } from '~/lib/near/data';
import { openAddress } from './helpers/stores';

async function countedFilterAt(search: string) {
  await openAddress(`/${search}`);
  const { $countedFilter } = await import('~/stores/map-filter');
  return $countedFilter;
}

describe('the filter options’ counts', () => {
  beforeEach(() => {
    window.matchMedia = vi.fn().mockReturnValue({ matches: false }) as unknown as typeof window.matchMedia;
  });
  afterEach(() => vi.useRealTimers());

  it('are for the filters in Explore', async () => {
    expect((await countedFilterAt('?taxon=212')).get()).toEqual({ taxonKeys: [212] });
  });

  it('are for the area in Near me, under the filters, and everywhere until a pin is set', async () => {
    const area = { lat: 52.5, lng: -1.5, radiusKm: 5, filter: { taxonKeys: [212] } };
    expect((await countedFilterAt('?near=1&at=52.5,-1.5&r=5&taxon=212')).get()).toEqual(nearFilter(area));
    expect((await countedFilterAt('?near=1&taxon=212')).get()).toEqual({ taxonKeys: [212] });
  });

  it('keep to this month in Near me when the area does', async () => {
    vi.useFakeTimers({ now: new Date(2026, 6, 15), toFake: ['Date'] });
    expect((await countedFilterAt('?near=1&at=52.5,-1.5&month=1')).get()).toMatchObject({ month: 7 });
  });

  it('are for the species and years in Analyse, whichever month shows', async () => {
    const $countedFilter = await countedFilterAt('?analyse=1&ak=5&ayr=2010-2020&am=4');
    expect($countedFilter.get()).toEqual({ taxonKey: 5, year: [2010, 2020] });
  });
});
