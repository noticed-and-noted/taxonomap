// @vitest-environment jsdom
/** What the map draws in Analyse: the filters it loads, the cells it counts and the scale its colours take. */
import { MIN_YEAR } from '~/lib/dates';

const CELL = 'POLYGON((0 0,1 0,1 1,0 0))';
const BIRDS = { key: 212, name: 'bird' };

async function loadStores(search = '') {
  // The last stores may still have a URL write pending, which would land on this address as the fresh stores load.
  (await import('~/stores/url-sync')).__resetUrlSync();
  vi.resetModules();
  history.replaceState(null, '', `/${search}`);
  return {
    ...(await import('~/stores/analyse')),
    ...(await import('~/stores/analyse-explore')),
    ...(await import('~/stores/explorer')),
    ...(await import('~/stores/map-filter')),
    ...(await import('~/stores/migration')),
    ...(await import('~/stores/mode')),
  };
}

beforeEach(() => {
  window.matchMedia = vi.fn().mockReturnValue({ matches: false }) as unknown as typeof window.matchMedia;
});

describe('the Analyse map’s filters', () => {
  it('loads Migration’s next month ahead, or the next two while playing, with the group’s too', async () => {
    const stores = await loadStores('?analyse=1&ak=5&am=1&ame=group');
    stores.$analyseGroup.set(BIRDS);
    expect(stores.$mapUpcoming.get().map((source) => source.filter.months)).toEqual([[2]]);
    stores.$analyseMonth.set(11);
    stores.$analysePlaying.set(true);
    const upcoming = stores.$mapUpcoming.get();
    expect(upcoming.map((source) => source.filter.months)).toEqual([[12], [1]]);
    expect(upcoming[0]!.baseline).toMatchObject({ taxonKey: BIRDS.key, months: [12] });
  });

  it('compares with the month before, wrapping round to December', async () => {
    const stores = await loadStores('?analyse=1&ak=5&am=1');
    expect(stores.$mapPrevious.get()).toMatchObject({ month: 12, filter: { taxonKey: 5, months: [12] } });
  });

  it('takes every record of the species on Spread, whatever the filters', async () => {
    const stores = await loadStores('?analyse=1&ak=5&photo=1&ayr=2010-2015');
    expect(stores.$analyseFilter.get()).toMatchObject({ hasImage: true });
    stores.$analyseView.set('spread');
    expect(stores.$analyseFilter.get()).toEqual({ taxonKey: 5, year: [2010, 2015] });
  });

  it('loads nothing ahead and compares with nothing outside Migration', async () => {
    const stores = await loadStores('?analyse=1&ak=5&av=spread');
    expect(stores.$mapUpcoming.get()).toEqual([]);
    expect(stores.$mapPrevious.get()).toBeNull();
    expect(stores.$mapBaseline.get()).toBeNull();
  });
});

describe('the map’s colours', () => {
  it('fit the records shown while filters are on, but never in an analysis', async () => {
    expect((await loadStores()).$fitsColours.get()).toBe(false);
    expect((await loadStores('?photo=1')).$fitsColours.get()).toBe(true);
    expect((await loadStores('?analyse=1&ak=5&photo=1')).$fitsColours.get()).toBe(false);
  });
});

describe('an Analyse cell’s records', () => {
  it('are Migration’s month in the cell, or all its months for the sparkline', async () => {
    const stores = await loadStores('?analyse=1&ak=5&am=4');
    expect(stores.analyseCellFilter(CELL)).toMatchObject({ taxonKey: 5, months: [4], geometry: CELL });
    expect(stores.analyseCellAllMonths(CELL)).not.toHaveProperty('months');
  });

  it('run from the first record up to Spread’s year, or cover the year alone', async () => {
    const counting = await loadStores('?analyse=1&ak=5&av=spread&ayr=2010-2015&ay=2012');
    expect(counting.analyseCellFilter(CELL)).toMatchObject({ year: [MIN_YEAR, 2012], geometry: CELL });
    const yearOnly = await loadStores('?analyse=1&ak=5&av=spread&ayr=2010-2015&ay=2012&asy=1');
    expect(yearOnly.analyseCellFilter(CELL)).toMatchObject({ year: [2012, 2012] });
  });

  it('are nothing to look up with no species picked', async () => {
    const stores = await loadStores('?analyse=1');
    expect(stores.analyseCellFilter(CELL)).toBeNull();
    expect(stores.analyseCellAllMonths(CELL)).toBeNull();
  });
});

describe('opening an Analyse cell in Explore', () => {
  const geometry = { ring: [] as [number, number][], wkt: CELL, tileTotal: 3 };

  it('shows Spread’s records up to its year', async () => {
    const stores = await loadStores('?analyse=1&ak=5&av=spread&ayr=2010-2015&ay=2012');
    stores.exploreAnalyseCell(geometry, [0.5, 0.5, 3]);
    expect(stores.$dateRange.get()).toEqual({ unit: 'y', from: null, to: '2012-12-31' });
    expect(stores.$months.get()).toEqual([]);
  });

  it('shows Spread’s year alone when the map counts each year alone', async () => {
    const stores = await loadStores('?analyse=1&ak=5&av=spread&ayr=2010-2015&ay=2012&asy=1');
    stores.exploreAnalyseCell(geometry, [0.5, 0.5, 3]);
    expect(stores.$dateRange.get()).toMatchObject({ from: '2012-01-01', to: '2012-12-31' });
  });

  it('brings every record, as Analyse counts every source', async () => {
    const stores = await loadStores('?analyse=1&ak=5');
    stores.exploreAnalyseCell(geometry, [0.5, 0.5, 3]);
    expect(stores.$citizenScience.get()).toBe(false);
  });

  it('stays in Analyse with no species picked', async () => {
    const stores = await loadStores('?analyse=1');
    stores.exploreAnalyseCell(geometry, [0.5, 0.5, 3]);
    expect(stores.$mode.get()).toBe('analyse');
  });
});

describe('Migration’s map colours', () => {
  const species = [10, 10, 10, 10, 10, 10, 10, 10, 10, 10, 10, 40];
  const everything = [2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 8];

  it('scale each month to an average one by the measure’s totals', async () => {
    const stores = await loadStores('?analyse=1&ak=5&am=12');
    stores.$migrationMonths.set({ species, baseline: null, measure: 'species' });
    expect(stores.$migrationRecordScale.get()).toBeCloseTo(12.5 / 40);
    stores.$migrationMonths.set({ species, baseline: everything, measure: 'world' });
    expect(stores.$migrationRecordScale.get()).toBeCloseTo(2.5 / 8);
  });

  it('keep plain record bins for plain records and the group share', async () => {
    const stores = await loadStores('?analyse=1&ak=5');
    stores.$migrationMonths.set({ species, baseline: null, measure: 'none' });
    expect(stores.$migrationRecordScale.get()).toBeNull();
    stores.$migrationMonths.set({ species, baseline: everything, measure: 'group' });
    expect(stores.$migrationRecordScale.get()).toBeNull();
  });

  it('hide cells under the fewest records set, only on Migration’s map', async () => {
    const migration = await loadStores('?analyse=1&ak=5&amr=7');
    expect(migration.$migrationMinRecords.get()).toBe(7);
    migration.$analyseView.set('spread');
    expect(migration.$migrationMinRecords.get()).toBeNull();
  });

  it('ignore a fewest-records link that isn’t a whole number above 0', async () => {
    const stores = await loadStores('?analyse=1&ak=5&amr=0');
    expect(stores.$analyseMinRecords.get()).toBe(2);
    stores.$analyseMinRecords.set(5);
    await vi.waitFor(() => expect(new URLSearchParams(location.search).get('amr')).toBe('5'));
  });
});
