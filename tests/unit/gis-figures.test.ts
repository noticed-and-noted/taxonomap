/** What GIS mode asks GBIF about a selection, and how it words the answers. */
import { loadCoast } from '~/lib/gis/coast';
import { decodeLines, encodeLines } from '~/lib/gis/coastLines';
import { againstUsual, changePercent, loadNewSpecies, loadTotals, loadYearComparison } from '~/lib/gis/figures';
import { loadSpeciesList, MOST_RECORDED_LISTED, type SpeciesList } from '~/lib/gis/speciesLists';
import { amountText, changeText, hexagonsText, joinNames, usualYearsText } from '~/lib/gis/words';
import { chartYears, lastWholeYear } from '~/lib/gis/years';
import type { LngLat } from '~/lib/gbif/params';
import { deflateSync } from 'node:zlib';
import { searchFacets, stubNetwork } from './helpers/network';

const { signal } = new AbortController();
const PLACE = { geometry: 'POLYGON((0 0,1 0,1 1,0 0))' };

/** GBIF's answer to a search of each year's records. */
const yearAnswer = (year: object[] | null) => ({ data: { occurrenceSearch: { facet: { year } } } });
const variablesOf = (url: URL) => url.searchParams.get('variables')!;
const queryOf = (url: URL) => url.searchParams.get('query')!;

describe('a selection’s totals', () => {
  const answer = {
    data: {
      occurrenceSearch: {
        documents: { total: 90 },
        facet: { year: [{ key: '2020', count: 50 }] },
        cardinality: { speciesKey: 25 },
      },
    },
  };

  it('come in one request, cancelled with the rest or not', async () => {
    const calls = stubNetwork(() => answer);
    const totals = { records: 90, species: 25, years: new Map([[2020, 50]]) };
    expect(await loadTotals(PLACE, signal)).toEqual(totals);
    expect(await loadTotals({ taxonKey: 1 })).toEqual(totals);
    expect(calls).toHaveLength(2);
  });
});

describe('a year against a usual one', () => {
  it('averages the five years before, one with no records counting as none', () => {
    expect(againstUsual(2025, (year) => (year === 2020 ? 50 : 10))).toEqual({ value: 10, usual: 18 });
    expect(changePercent({ value: 12, usual: 10 })).toBe(20);
    expect(changePercent({ value: 12, usual: 0 })).toBeNull();
  });

  it('loads records, species and months for all six years at once', async () => {
    const bucket = (key: string, count: number, species: number | null, month: object[] | null) => ({
      key,
      count,
      occurrences: { cardinality: { speciesKey: species }, facet: { month } },
    });
    const calls = stubNetwork(() =>
      yearAnswer([bucket('2025', 60, 12, [{ key: '5', count: 60 }]), bucket('2024', 50, null, null)]),
    );
    const comparison = await loadYearComparison({ ...PLACE, eventDate: '2020-01-01,2020-02-01' }, 2025, signal);
    expect(comparison.records).toEqual({ value: 60, usual: 10 });
    expect(comparison.species).toEqual({ value: 12, usual: 0 });
    expect(comparison.months).toHaveLength(12);
    expect(comparison.months[4]).toEqual({ value: 60, usual: 0 });
    expect(calls).toHaveLength(1);
    expect(variablesOf(calls[0]!)).toContain('2020');
    expect(variablesOf(calls[0]!)).not.toContain('eventDate');
  });

  it('is none in a place without records', async () => {
    stubNetwork(() => yearAnswer(null));
    expect((await loadYearComparison(PLACE, 2024)).records).toEqual({ value: 0, usual: 0 });
  });

  it('counts a species as new only in the first year it was recorded', async () => {
    const inYear = (key: string, species: number[] | null) => ({
      key,
      count: 1,
      occurrences: { facet: { speciesKey: species && species.map((each) => ({ key: String(each), count: 1 })) } },
    });
    stubNetwork((url) =>
      queryOf(url).includes('query Years')
        ? yearAnswer([inYear('2020', [1, 2, 3, 4, 5, 6]), inYear('2022', null), inYear('2025', [1, 6, 7, 8])])
        : searchFacets([['speciesKey', [[1, 9]]]]),
    );
    expect(await loadNewSpecies(PLACE, 2025, signal)).toEqual({ value: 2, usual: 1 });
  });
});

describe('the species lists', () => {
  it.each<[SpeciesList, number[]]>([
    ['found', [1, 2]],
    ['gone', [1, 2]],
    ['new', [3]],
    ['threatened', [4]],
  ])('%s', async (list, keys) => {
    stubNetwork((url) => {
      const sent = variablesOf(url);
      if (sent.includes('iucnRedListCategory')) {
        return searchFacets([
          ['country', []],
          ['speciesKey', [[4, 1]]],
          ['speciesKey', []],
          ['speciesKey', []],
        ]);
      }
      const found: [number, number][] = [
        [1, 90],
        [2, 50],
      ];
      return searchFacets([
        ['speciesKey', found],
        ['speciesKey', [[3, 20]]],
      ]);
    });
    const species = await loadSpeciesList({ list, filter: { taxonKey: 1 }, isWhole: true }, signal);
    expect(species.map(({ key }) => key)).toEqual(keys);
  });

  it('asks only for the most recorded of a place with too many', async () => {
    const calls = stubNetwork(() => searchFacets([['speciesKey', [[1, 90]]]]));
    const species = await loadSpeciesList({ list: 'found', filter: { taxonKey: 2 }, isWhole: false }, signal);
    expect(species).toEqual([{ key: 1, records: 90 }]);
    expect(decodeURIComponent(calls[0]!.href)).toContain(String(MOST_RECORDED_LISTED));
  });
});

describe('wording', () => {
  it('says which way a figure went', () => {
    expect(changeText({ value: 12, usual: 10 })).toEqual({ text: '▲ 20%', spoken: 'Up 20%', direction: 'up' });
    expect(changeText({ value: 8, usual: 10 })).toEqual({ text: '▼ 20%', spoken: 'Down 20%', direction: 'down' });
    expect(changeText({ value: 10, usual: 10 })).toEqual({ text: '0%', spoken: 'No change', direction: 'none' });
    expect(changeText({ value: 10, usual: 0 })).toMatchObject({ text: '–', direction: 'none' });
  });

  it('shortens large counts, and joins names', () => {
    expect([9457, 243_210, 1_234_567].map(amountText)).toEqual(['9,457', '243K', '1.2M']);
    expect([1, 19].map(hexagonsText)).toEqual(['1 hexagon', '19 hexagons']);
    expect(joinNames(['A', 'B', 'C'])).toBe('A, B and C');
    expect(usualYearsText(2025)).toBe('2020 to 2024');
  });

  it('charts the years from 2006 to this one', () => {
    const now = new Date('2026-06-01');
    expect(chartYears(now)).toHaveLength(21);
    expect(chartYears().at(-1)).toBe(new Date().getFullYear());
    expect(lastWholeYear(now)).toBe(2025);
    expect(lastWholeYear()).toBe(new Date().getFullYear() - 1);
  });
});

describe('the coastline', () => {
  const LINES: LngLat[][] = [
    [
      [0, 0],
      [-179.999, 85.5],
      [12.345, -60.001],
    ],
    [[1, 1]],
  ];

  it('unpacks what was packed', async () => {
    const packed = encodeLines(LINES);
    expect(decodeLines(packed)).toEqual(LINES);
    stubNetwork(() => new Response(Uint8Array.from(deflateSync(packed))));
    expect(await loadCoast()).toEqual({ type: 'MultiLineString', coordinates: LINES });
  });
});
