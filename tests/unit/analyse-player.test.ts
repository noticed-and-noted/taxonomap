// @vitest-environment jsdom
/** Analyse's shared player and Migration's months: loading them, the measure's words, and the map's month scale. */
import type { RecordingGroup } from '~/lib/analyse/effort';

const BIRDS: RecordingGroup = { key: 212, name: 'bird' };
const gbif = vi.hoisted(() => ({
  monthFacetsFor: (_filter: { taxonKey?: number }) => [] as { name: string; count: number }[],
}));

vi.mock('~/lib/gbif', async (importOriginal) => ({
  ...(await importOriginal<typeof import('~/lib/gbif')>()),
  occurrenceFacets: async (filter: { taxonKey?: number }) => ({
    count: 0,
    facets: { month: gbif.monthFacetsFor(filter) },
  }),
}));

const flush = () => new Promise((resolve) => setTimeout(resolve));

/** Fresh stores for a URL, as a page load would give. */
async function loadAt(search: string) {
  // The last stores may still have a URL write pending, which would land on this address as the fresh stores load.
  (await import('~/stores/url-sync')).__resetUrlSync();
  vi.resetModules();
  window.matchMedia = vi.fn().mockReturnValue({ matches: false }) as unknown as typeof window.matchMedia;
  history.replaceState(null, '', `/${search}`);
  const { effectScope } = await import('vue');
  return {
    scope: effectScope(),
    ...(await import('~/stores/analyse')),
    ...(await import('~/stores/migration')),
    ...(await import('~/stores/spread')),
    ...(await import('~/stores/map-messages')),
  };
}

beforeEach(() => {
  gbif.monthFacetsFor = (filter) =>
    filter.taxonKey === 5
      ? [
          { name: '1', count: 10 },
          { name: '2', count: 30 },
        ]
      : [
          { name: '1', count: 100 },
          { name: '2', count: 300 },
        ];
});

describe('recordsByMonth', () => {
  it('lists records per month, January first, and none for an empty facet', async () => {
    const { recordsByMonth } = await import('~/lib/analyse/months');
    expect((await recordsByMonth({ taxonKey: 5 }, new AbortController().signal)).slice(0, 3)).toEqual([10, 30, 0]);
    gbif.monthFacetsFor = () => undefined as unknown as [];
    expect(await recordsByMonth({}, new AbortController().signal)).toEqual(Array(12).fill(0));
  });
});

describe('useMigrationMonths', () => {
  it("loads the species' months, with the baseline its measure needs, while Migration shows", async () => {
    const stores = await loadAt('?analyse=1&ak=5&ame=world');
    const { useMigrationMonths } = await import('~/composables/useMigrationMonths');
    stores.scope.run(() => useMigrationMonths());
    await flush();
    expect(stores.$migrationMonths.get()).toMatchObject({
      measure: 'world',
      baseline: [100, 300, ...Array(10).fill(0)],
    });

    stores.$analyseView.set('spread');
    await flush();
    expect(stores.$migrationMonths.get()).toBeNull();
    stores.$analyseView.set('migration');
    await flush();
    stores.scope.stop();
    expect(stores.$migrationMonths.get()).toBeNull();
  });

  it('shows plain records for the group share until the group is known', async () => {
    const stores = await loadAt('?analyse=1&ak=5&ame=group');
    const { useMigrationMonths } = await import('~/composables/useMigrationMonths');
    stores.scope.run(() => useMigrationMonths());
    await flush();
    expect(stores.$migrationMonths.get()).toMatchObject({ measure: 'none', baseline: null });
    stores.$analyseGroup.set(BIRDS);
    await flush();
    expect(stores.$migrationMonths.get()).toMatchObject({
      measure: 'group',
      baseline: [100, 300, ...Array(10).fill(0)],
    });
    stores.scope.stop();
  });
});

describe("Migration's map scale", () => {
  it('evens out each month for per million and its own share, and leaves the rest alone', async () => {
    const stores = await loadAt('?analyse=1&ak=5&am=2');
    const species = [10, 30, ...Array(10).fill(0)];
    const baseline = [100, 300, ...Array(10).fill(0)];
    expect(stores.$migrationRecordScale.get()).toBeNull();
    stores.$migrationMonths.set({ species, baseline, measure: 'species' });
    expect(stores.$migrationRecordScale.get()).toBeCloseTo(40 / 12 / 30);
    stores.$migrationMonths.set({ species, baseline, measure: 'world' });
    expect(stores.$migrationRecordScale.get()).toBeCloseTo(400 / 12 / 300);
    stores.$migrationMonths.set({ species, baseline: null, measure: 'world' });
    expect(stores.$migrationRecordScale.get()).toBeNull();
    stores.$migrationMonths.set({ species, baseline, measure: 'group' });
    expect(stores.$migrationRecordScale.get()).toBeNull();
  });
});

describe('useMigrationMeasure', () => {
  it('says each month in the words of its measure', async () => {
    const stores = await loadAt('?analyse=1&ak=5&am=2');
    const { useMigrationMeasure } = await import('~/composables/useMigrationMeasure');
    const measure = stores.scope.run(() => useMigrationMeasure())!;
    expect(measure.values.value).toEqual([]);
    expect(measure.currentText.value).toBe('');
    expect(measure.chartLabel.value).toBe('Records by month');

    const species = [1, 30, ...Array(10).fill(0)];
    const baseline = [10, 300, ...Array(10).fill(0)];
    stores.$migrationMonths.set({ species, baseline: null, measure: 'none' });
    expect(measure.currentText.value).toBe('30 records');
    expect(measure.valueText(1)).toBe('1 record');

    stores.$migrationMonths.set({ species, baseline, measure: 'group' });
    expect(measure.currentText.value).toBe('10% of group records');
    stores.$analyseGroup.set(BIRDS);
    expect(measure.currentText.value).toBe('10% of bird records');
    expect(measure.chartLabel.value).toBe('Share of records by month');

    stores.$migrationMonths.set({ species, baseline, measure: 'world' });
    expect(measure.valueText(2.5)).toBe('2.5 per million records');
    stores.$migrationMonths.set({ species, baseline: null, measure: 'species' });
    expect(measure.valueText(0.25)).toBe('25% of its records');
    stores.scope.stop();
  });
});

describe('useAnalysePlayback', () => {
  afterEach(() => vi.useRealTimers());

  it("steps Migration's month round the year, once the map has drawn", async () => {
    vi.useFakeTimers();
    const stores = await loadAt('?analyse=1&ak=5&am=12&apl=fast');
    const { useAnalysePlayback } = await import('~/composables/useAnalysePlayback');
    const player = stores.scope.run(() => useAnalysePlayback())!;
    expect(player.unit.value).toBe('month');
    expect(player.stepLabel.value).toBe('December');

    player.toggle();
    vi.advanceTimersByTime(600);
    expect(stores.$analyseMonth.get()).toBe(12);
    stores.$mapLoad.set({ loading: false, done: 0, total: 0 });
    vi.advanceTimersByTime(150);
    expect(stores.$analyseMonth.get()).toBe(1);
    player.step(-1);
    expect(stores.$analyseMonth.get()).toBe(12);
    stores.scope.stop();
  });

  it("steps Spread's year within its range once its cells load, and pauses on another view", async () => {
    vi.useFakeTimers();
    const stores = await loadAt('?analyse=1&ak=5&av=spread&ayr=2001-2003&ay=2003');
    const { useAnalysePlayback } = await import('~/composables/useAnalysePlayback');
    const { nextTick } = await import('vue');
    const player = stores.scope.run(() => useAnalysePlayback())!;
    expect(player.unit.value).toBe('year');
    expect(player.stepLabel.value).toBe('2003');

    player.toggle();
    vi.advanceTimersByTime(1100);
    expect(stores.$analyseYear.get()).toBe(2003);
    stores.$loadedSpreadCells.set({
      tiles: [],
      hexes: new Map(),
      firstYears: new Map(),
      countsBefore: new Map(),
      countsByYear: new Map(),
    });
    vi.advanceTimersByTime(150);
    expect(stores.$analyseYear.get()).toBe(2001);

    stores.$analyseView.set('migration');
    await nextTick();
    expect(player.isPlaying.value).toBe(false);
    stores.scope.stop();
  });
});

describe('useMigrationMonths, replaced', () => {
  it('drops a load that a newer one replaced', async () => {
    const stores = await loadAt('?analyse=1&ak=5');
    const { useMigrationMonths } = await import('~/composables/useMigrationMonths');
    stores.scope.run(() => useMigrationMonths());
    stores.$analyseTaxon.set(6);
    await flush();
    await flush();
    expect(stores.$migrationMonths.get()?.species.slice(0, 2)).toEqual([100, 300]);
    stores.scope.stop();
  });
});
