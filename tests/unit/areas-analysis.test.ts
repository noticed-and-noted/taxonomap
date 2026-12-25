/** What GIS mode asks GBIF about areas, and works out from the answers. */
import { countShared, equalDraw } from '~/lib/areas/compare';
import { areaFilter, loadAreaFigures, loadAreaSpecies } from '~/lib/areas/data';
import { rarefy } from '~/lib/areas/rarefy';
import { MAX_FACET_SPECIES } from '~/lib/gbif';
import { predicatesOf, searchFacets, stubNetwork } from './helpers/network';

const SHAPE = {
  kind: 'polygon',
  corners: [
    [0, 0],
    [1, 0],
    [1, 1],
  ],
} as const;

it('loads an area’s totals, threatened species and whole list, from present records only', async () => {
  const calls = stubNetwork((url) => {
    const query = url.searchParams.get('query')!;
    if (query.includes('cardinality')) {
      return {
        data: {
          occurrenceSearch: { documents: { total: 90 }, facet: { speciesKey: [] }, cardinality: { speciesKey: 25 } },
        },
      };
    }
    const isThreatened = url.searchParams.get('variables')!.includes('iucnRedListCategory');
    if (!isThreatened) return searchFacets([['speciesKey', [[7, 80]]]]);
    return searchFacets([
      ['country', []],
      ['speciesKey', [[8, 1]]],
      ['speciesKey', []],
      ['speciesKey', [[9, 2]]],
    ]);
  });
  const figures = await loadAreaFigures(areaFilter(SHAPE, {}), new AbortController().signal);
  expect(figures).toEqual({
    records: 90,
    species: 25,
    threatened: 2,
    list: { counts: [{ name: '7', count: 80 }], isWhole: true },
  });
  expect(calls).toHaveLength(3);
  for (const url of calls) expect(url.searchParams.get('variables')).toContain('PRESENT');
});

describe('loadAreaSpecies', () => {
  const speciesFacet = (size: number) =>
    searchFacets([['speciesKey', Array.from({ length: size }, (_unused, index) => [index + 1, size - index])]]);

  it('reads every species in one request, past the 5,000 REST would page through', async () => {
    const calls = stubNetwork(() => speciesFacet(12_000));
    const species = await loadAreaSpecies(areaFilter(SHAPE, { taxonKeys: [101] }), new AbortController().signal);
    expect(species.isWhole).toBe(true);
    expect(species.counts).toHaveLength(12_000);
    expect(species.counts[0]).toEqual({ name: '1', count: 12_000 });
    expect(calls).toHaveLength(1);
    expect(predicatesOf(calls[0]!)[0]).toMatchObject({ occurrenceStatus: ['PRESENT'], taxonKey: ['101'] });
  });

  it('says when an answer is full, so may lack some', async () => {
    stubNetwork(() => speciesFacet(MAX_FACET_SPECIES));
    expect((await loadAreaSpecies({ taxonKey: 102 })).isWhole).toBe(false);
  });

  it('compares areas of many species on all of them', async () => {
    // Species 1 to 7,500 in one area and 5,001 to 17,000 in the other, each recorded twice.
    const area = (from: number, size: number): [string, [number, number][]][] => [
      ['speciesKey', Array.from({ length: size }, (_unused, index) => [from + index, 2])],
    ];
    const answers = [searchFacets(area(1, 7500)), searchFacets(area(5001, 12_000))];
    stubNetwork(() => answers.shift());
    const first = await loadAreaSpecies({ taxonKey: 103 });
    const second = await loadAreaSpecies({ taxonKey: 104 });
    expect(countShared([first, second])).toBe(2500);

    const equal = equalDraw([first, second])!;
    expect(equal.draw).toBe(15_000);
    // Of the second area's 24,000 records, a draw misses both of a species' two with this chance.
    const missed = (9000 / 24_000) * (8999 / 23_999);
    expect(equal.species[0]).toBe(7500);
    expect(equal.species[1]).toBeCloseTo(12_000 * (1 - missed), 3);
  });
});

it('counts the species every area has', () => {
  const list = (...names: string[]) => ({ counts: names.map((name) => ({ name, count: 1 })), isWhole: true });
  expect(countShared([list('a', 'b', 'c'), list('c', 'b', 'd'), list('b')])).toBe(1);
  expect(countShared([])).toBe(0);
});

describe('rarefy', () => {
  it('matches the exact expectation worked out by hand', () => {
    // Two species of 2 records each: a draw of 2 of the 4 misses each with a chance of 1 in 6.
    expect(rarefy([2, 2], 2)).toBeCloseTo(2 * (5 / 6), 10);
    // One record drawn is always one species.
    expect(rarefy([50, 30, 20], 1)).toBeCloseTo(1, 9);
  });

  it('counts a species the draw can’t miss as certain, and all of them in a full draw', () => {
    expect(rarefy([9, 1], 2)).toBeCloseTo(1.2, 10);
    expect(rarefy([3, 4], 7)).toBe(2);
  });

  it('stays exact over the millions of records an area can hold', () => {
    const expected = rarefy([5_000_000, 5_000_000, 1], 1_000_000);
    expect(expected).toBeCloseTo(2 + 1_000_000 / 10_000_001, 4);
  });
});

describe('equalDraw', () => {
  const list = (...counts: number[]) => ({
    counts: counts.map((count, index) => ({ name: String(index), count })),
    isWhole: true,
  });

  it('draws as many records as the least recorded area has, leaving out an empty one', () => {
    const equal = equalDraw([list(2, 2), list(1, 1), list()]);
    expect(equal?.draw).toBe(2);
    expect(equal?.species[0]).toBeCloseTo(5 / 3, 10);
    expect(equal?.species.slice(1)).toEqual([2, null]);
  });

  it('is not worked out for one recorded area, or from a list cut short', () => {
    expect(equalDraw([list(2, 2), list()])).toBeNull();
    expect(equalDraw([list(2, 2), { ...list(1), isWhole: false }])).toBeNull();
  });
});
