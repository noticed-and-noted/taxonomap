// @vitest-environment jsdom
/** The panel data composables, run in a Vue effect scope against a fake GBIF. */
import { effectScope, nextTick } from 'vue';
import type { TreeNodeRow } from '~/lib/data/types';
import { facets, isGraphql, namedFacets, snapshots, stubNetwork } from './helpers/network';

const TREE: TreeNodeRow[] = [{ k: 212, n: 'Aves', c: 'Birds', r: 'C', o: 1, s: 1 }];
const YEARS = {
  v: 1,
  generated: '',
  total: 3,
  years: [
    [2000, 1],
    [2001, 2],
  ],
};
const CELL = { ring: [] as [number, number][], wkt: 'POLYGON((0 0,1 0,1 1,0 0))', level: 5, tileTotal: 9 };
const CELL_POINT = [0.5, 0.5, 0] as const;

async function load() {
  vi.resetModules();
  return {
    explorer: { ...(await import('~/stores/explorer')), ...(await import('~/stores/map-messages')) },
    hex: await import('~/composables/useHexSummary'),
    years: await import('~/composables/useYearHistogram'),
  };
}

function run<T>(callback: () => T) {
  const scope = effectScope();
  const result = scope.run(callback) as T;
  return { result, stop: () => scope.stop() };
}

afterEach(() => vi.unstubAllGlobals());

describe('useHexSummary', () => {
  it('loads the selected cell: count, the species total and the first page of species', async () => {
    const firstPage = Array.from({ length: 20 }, (_unused, index) => ({
      key: String(index + 1),
      count: 40 - index,
      taxon: { scientificName: `Species ${index + 1}` },
    }));
    const calls = stubNetwork((url) => {
      if (!isGraphql(url)) return snapshots({ tree: TREE, names: [] })(url);
      if (url.searchParams.get('query')?.includes('DatedRecords'))
        return {
          data: { occurrenceSearch: { documents: { total: 40, results: [{ key: '1', eventDate: '2026-05-06' }] } } },
        };
      if (url.searchParams.get('query')?.includes('from: 20'))
        return namedFacets(40, 'speciesKey', [[21, 2, 'Pica pica']]);
      return {
        data: {
          occurrenceSearch: {
            documents: { total: 40 },
            facet: { speciesKey: firstPage },
            cardinality: { speciesKey: 21 },
          },
        },
      };
    });
    const { explorer, hex } = await load();
    explorer.$selectedHex.set(CELL_POINT);
    const { result: summary, stop } = run(() => hex.useHexSummary());
    expect(summary.count.value).toBeNull();
    explorer.$hexGeometry.set(CELL);
    await vi.waitFor(() => expect(summary.species.value).toHaveLength(20));
    expect(summary.species.value[0]).toMatchObject({ key: 1, scientificName: 'Species 1' });
    expect(summary.count.value).toBe(40);
    expect(summary.speciesTotal.value).toBe(21);
    expect(summary.hasMoreSpecies.value).toBe(true);
    expect(summary.loading.value).toBe(false);
    // Totals, the species count and named species in one request, limited to the cell.
    const facetCalls = calls.filter(isGraphql).filter((url) => url.searchParams.get('query')?.includes('classKey'));
    expect(facetCalls).toHaveLength(1);
    await vi.waitFor(() => expect(summary.recent.value?.newest?.eventDate).toBe('2026-05-06'));
    expect(facetCalls[0]!.searchParams.get('variables')).toContain(JSON.stringify(CELL.wkt));
    expect(facetCalls[0]!.searchParams.get('query')).toMatch(
      /classKey.*speciesKey\(size: 20\).*cardinality \{ speciesKey \}/s,
    );

    // The next page starts after the rows shown; a short page means there are no more.
    await summary.loadMoreSpecies();
    expect(summary.species.value.map((row) => row.key).slice(-2)).toEqual([20, 21]);
    expect(summary.hasMoreSpecies.value).toBe(false);
    const pageCall = calls.filter(isGraphql).find((url) => url.searchParams.get('query')?.includes('from: 20'))!;
    expect(pageCall.searchParams.get('query')).toMatch(/speciesKey\(size: 20, from: 20\)/);
    expect(pageCall.searchParams.get('variables')).toContain(JSON.stringify(CELL.wkt));
    stop();
  });

  it('reports a failure as a UI error kind', async () => {
    stubNetwork(() => new Response('bad', { status: 400 }));
    const { explorer, hex } = await load();
    explorer.$selectedHex.set(CELL_POINT);
    const { result: summary, stop } = run(() => hex.useHexSummary());
    explorer.$hexGeometry.set(CELL);
    await vi.waitFor(() => expect(summary.error.value).toBe('bad-request'));
    expect(summary.loading.value).toBe(false);
    stop();
  });

  it('waits for a selected cell, and lists all results once it is deselected', async () => {
    const calls = stubNetwork((url) =>
      isGraphql(url) ? namedFacets(5, 'classKey', []) : snapshots({ tree: TREE })(url),
    );
    const { explorer, hex } = await load();
    explorer.$selectedHex.set(CELL_POINT);
    const { result: summary, stop } = run(() => hex.useHexSummary());
    await nextTick();
    expect(calls.filter(isGraphql)).toHaveLength(0);

    explorer.clearHexSelection();
    await vi.waitFor(() => expect(summary.count.value).toBe(5));
    expect(calls.filter(isGraphql)[0]!.searchParams.get('variables')).not.toContain('POLYGON');
    stop();
  });
});

describe('useYearHistogram', () => {
  it('uses the baked years with no filters, then one live facet with them', async () => {
    const calls = stubNetwork((url) => {
      if (url.pathname === '/data/years.json') return YEARS;
      return facets(9, 'YEAR', [[1990, 9]]);
    });
    const { explorer, years } = await load();
    const { result: histogram, stop } = run(() => years.useYearHistogram());
    await vi.waitFor(() => expect(histogram.loading.value).toBe(false));
    expect([...histogram.counts.value]).toEqual([
      [2000, 1],
      [2001, 2],
    ]);
    expect(histogram.live.value).toBe(false);

    explorer.$hasPhoto.set(true);
    await vi.waitFor(() => expect(histogram.live.value).toBe(true));
    expect([...histogram.counts.value]).toEqual([[1990, 9]]);
    const live = calls.find((url) => url.pathname === '/v1/occurrence/search')!;
    expect(live.searchParams.get('mediaType')).toBe('StillImage');

    // The date filter itself never changes the histogram.
    const before = calls.length;
    explorer.$dateRange.set({ unit: 'y', from: '1990-01-01', to: '2000-12-31' });
    await nextTick();
    explorer.$dateRange.set({ preset: '1m' });
    await nextTick();
    expect(calls).toHaveLength(before);
    stop();
  });
});

describe('useYearHistogram races', () => {
  it('drops the baked years when a filter arrives first, and reads a live answer without years as none', async () => {
    let releaseYears!: () => void;
    const yearsHeld = new Promise<void>((resolve) => (releaseYears = resolve));
    stubNetwork(async (url) => {
      if (url.pathname === '/data/years.json') {
        await yearsHeld;
        return YEARS;
      }
      return { count: 0, results: [], facets: [] };
    });
    // Earlier tests leave their filters in the URL.
    history.replaceState(null, '', '/');
    const { explorer, years } = await load();
    const { result: histogram, stop } = run(() => years.useYearHistogram());
    explorer.$hasPhoto.set(true);
    await vi.waitFor(() => expect(histogram.live.value).toBe(true));
    releaseYears();
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect([...histogram.counts.value]).toEqual([]);
    expect(histogram.live.value).toBe(true);
    explorer.$hasPhoto.set(false);
    stop();
  });
});

describe('useLatestLoad', () => {
  it('lets only the latest run publish, aborting the one before', async () => {
    const { useLatestLoad } = await import('~/composables/useLatestLoad');
    const { result: latest, stop } = run(() => useLatestLoad());
    const signals: AbortSignal[] = [];
    let release!: () => void;
    const first = latest.run(async (signal) => {
      signals.push(signal);
      await new Promise<void>((resolve) => (release = resolve));
      throw new Error('superseded runs never report errors');
    });
    const second = latest.run(async (signal) => void signals.push(signal));
    await second;
    expect(signals.map((signal) => signal.aborted)).toEqual([true, false]);
    expect(latest.loading.value).toBe(false);
    release();
    await first;
    expect(latest.error.value).toBeNull();
    stop();
  });

  it('reports the latest run’s failure', async () => {
    const { useLatestLoad } = await import('~/composables/useLatestLoad');
    const { result: latest, stop } = run(() => useLatestLoad());
    await latest.run(async () => {
      throw new Error('boom');
    });
    expect(latest.error.value).toBe('unknown');
    stop();
  });
});
