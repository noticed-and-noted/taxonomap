// @vitest-environment jsdom
/** A pinned Analyse cell's details: its country, top sources and recorders, and its records over time. */
import { effectScope } from 'vue';
import type { SpreadCells } from '~/lib/analyse/spread';

const facetCalls = vi.hoisted(() => [] as { filter: unknown; fields: string[] }[]);
const facetAnswer = vi.hoisted(() => ({ country: 'GB' }));

vi.mock('~/lib/gbif', async (importOriginal) => ({
  ...(await importOriginal<typeof import('~/lib/gbif')>()),
  occurrenceFacets: async (filter: unknown, fields: string[]) => {
    facetCalls.push({ filter, fields });
    return {
      count: 8,
      facets: {
        year: [
          { name: '2018', count: 1 },
          { name: '2019', count: 3 },
          { name: '2020', count: 4 },
        ],
      },
    };
  },
  namedOccurrenceFacets: async (filter: unknown, fields: string[]) => {
    facetCalls.push({ filter, fields });
    return {
      count: 40,
      facets: {
        country: [{ name: facetAnswer.country, count: 40 }],
        datasetKey: [{ name: 'abc', label: 'eBird', count: 30 }],
        recordedBy: [{ name: 'A. Birder', count: 12 }],
        month: [
          { name: '4', count: 9 },
          { name: '5', count: 31 },
        ],
      },
    };
  },
}));

const CELL = 'POLYGON((0 0,1 0,1 1,0 0))';

async function loadCell(search: string) {
  // The last stores may still have a URL write pending, which would land on this address as the fresh stores load.
  (await import('~/stores/url-sync')).__resetUrlSync();
  vi.resetModules();
  history.replaceState(null, '', `/${search}`);
  return {
    ...(await import('~/composables/useAnalyseCell')),
    ...(await import('~/stores/spread')),
  };
}

const flush = () => new Promise((resolve) => setTimeout(resolve));

beforeEach(() => {
  facetCalls.length = 0;
  facetAnswer.country = 'GB';
  window.matchMedia = vi.fn().mockReturnValue({ matches: false }) as unknown as typeof window.matchMedia;
});

describe('useAnalyseCell', () => {
  it('loads Migration’s cell: its country, top sources and recorders, and its records each month', async () => {
    const { useAnalyseCell } = await loadCell('?analyse=1&ak=5&am=5');
    const cell = effectScope().run(() => useAnalyseCell(CELL, CELL))!;
    await flush();
    expect(cell.country.value).toBe('United Kingdom');
    expect(cell.total.value).toBe(40);
    expect(cell.lists.value.sources).toEqual([{ name: 'eBird', count: 30 }]);
    expect(cell.lists.value.recorders).toEqual([{ name: 'A. Birder', count: 12 }]);
    expect(cell.series.value).toMatchObject({ unit: 'month', selected: 4 });
    expect(cell.series.value!.values.slice(3, 5)).toEqual([9, 31]);
    expect(facetCalls).toHaveLength(2);
  });

  it('loads again on a new step', async () => {
    const { useAnalyseCell } = await loadCell('?analyse=1&ak=5&am=5');
    const { $analyseMonth } = await import('~/stores/analyse');
    const cell = effectScope().run(() => useAnalyseCell(CELL, CELL))!;
    await flush();
    $analyseMonth.set(6);
    await flush();
    expect(facetCalls).toHaveLength(4);
    expect(cell.series.value).toMatchObject({ selected: 5 });
  });

  it('counts Spread’s series live over the cell, each year up to it', async () => {
    const { useAnalyseCell, $loadedSpreadCells } = await loadCell('?analyse=1&ak=5&av=spread&ayr=2019-2020');
    const outline: GeoJSON.Polygon = {
      type: 'Polygon',
      coordinates: [
        [
          [0, 0],
          [1, 0],
          [1, 1],
          [0, 0],
        ],
      ],
    };
    // The tile's own counts are estimates the series doesn't use.
    const cells: SpreadCells = {
      tiles: [],
      hexes: new Map([
        ['cell', { type: 'Feature', properties: { id: 'cell', total: 2, home: true }, geometry: outline }],
      ]),
      firstYears: new Map([['cell', 2019]]),
      countsBefore: new Map(),
      countsByYear: new Map([
        [2019, new Map([['cell', 1]])],
        [2020, new Map([['cell', 1]])],
      ]),
    };
    $loadedSpreadCells.set(cells);
    facetAnswer.country = 'ZZ';
    const cell = effectScope().run(() => useAnalyseCell(CELL, 'cell'))!;
    expect(cell.series.value).toBeNull();
    await flush();
    expect(cell.series.value).toEqual({ unit: 'year', values: [4, 8], labels: ['2019', '2020'], selected: 1 });
    expect(cell.country.value).toBeNull();
    expect(facetCalls.map((call) => call.fields)).toEqual([['country', 'datasetKey', 'recordedBy'], ['year']]);
    expect(facetCalls[1]!.filter).toMatchObject({ taxonKey: 5, georeferenced: true, geometry: CELL });
  });

  it('has no series for a Spread cell that isn’t loaded', async () => {
    const { useAnalyseCell, $loadedSpreadCells } = await loadCell('?analyse=1&ak=5&av=spread&ayr=2019-2020');
    $loadedSpreadCells.set({
      tiles: [],
      hexes: new Map(),
      firstYears: new Map(),
      countsBefore: new Map(),
      countsByYear: new Map(),
    });
    const cell = effectScope().run(() => useAnalyseCell(CELL, 'cell'))!;
    await flush();
    expect(cell.series.value).toBeNull();
  });

  it('drops a load that lands after the tip has closed', async () => {
    const { useAnalyseCell } = await loadCell('?analyse=1&ak=5&am=5');
    const scope = effectScope();
    const cell = scope.run(() => useAnalyseCell(CELL, CELL))!;
    scope.stop();
    await flush();
    expect(cell.country.value).toBeNull();
    expect(cell.total.value).toBe(0);
  });

  it('loads nothing outside Analyse', async () => {
    const { useAnalyseCell } = await loadCell('');
    const cell = effectScope().run(() => useAnalyseCell(CELL, CELL))!;
    await flush();
    expect(facetCalls).toEqual([]);
    expect(cell.loading.value).toBe(false);
  });
});
