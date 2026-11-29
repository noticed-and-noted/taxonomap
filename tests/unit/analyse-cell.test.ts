// @vitest-environment jsdom
/** A pinned Analyse cell's details: its country, top sources and recorders, and its records over time. */
import { effectScope } from 'vue';
import type { SpreadCells } from '~/lib/analyse/spread';

const facetCalls = vi.hoisted(() => [] as { filter: unknown; fields: string[] }[]);
const facetAnswer = vi.hoisted(() => ({ country: 'GB' }));

vi.mock('~/lib/gbif', async (importOriginal) => ({
  ...(await importOriginal<typeof import('~/lib/gbif')>()),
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

  it('draws Spread’s series from the cells loaded, asking GBIF only for the step’s facets', async () => {
    const { useAnalyseCell, $loadedSpreadCells } = await loadCell('?analyse=1&ak=5&av=spread&ayr=2019-2020');
    const cells: SpreadCells = {
      hexes: new Map(),
      firstYears: new Map([['cell', 2019]]),
      countsBefore: new Map(),
      countsByYear: new Map([
        [2019, new Map([['cell', 3]])],
        [2020, new Map([['cell', 4]])],
      ]),
    };
    $loadedSpreadCells.set(cells);
    facetAnswer.country = 'ZZ';
    const cell = effectScope().run(() => useAnalyseCell(CELL, 'cell'))!;
    expect(cell.series.value).toEqual({ unit: 'year', values: [3, 7], labels: ['2019', '2020'], selected: 1 });
    await flush();
    expect(cell.country.value).toBeNull();
    expect(facetCalls.map((call) => call.fields)).toEqual([['country', 'datasetKey', 'recordedBy']]);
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
