/** What Areas mode asks GBIF and works out from the answers. */
import { equalDraw, speciesOverlap } from '~/lib/areas/compare';
import { areaFilter, loadAreaSpecies, loadAreaSummary } from '~/lib/areas/data';
import { namedSpecies } from '~/lib/areas/names';
import { rarefy } from '~/lib/areas/rarefy';
import { MAX_FACET_SPECIES } from '~/lib/gbif';
import { isGraphql, predicateOf, predicatesOf, searchFacets, stubNetwork } from './helpers/network';

const SHAPE = {
  kind: 'polygon',
  corners: [
    [0, 0],
    [1, 0],
    [1, 1],
  ],
} as const;

/** GBIF's answer to a summary's facets. */
const summaryAnswer = (facet: object, species: number) => ({
  data: { occurrenceSearch: { documents: { total: 90 }, facet, cardinality: { speciesKey: species } } },
});
const FACETS = {
  year: [
    { key: 2020, count: 50 },
    { key: 1999, count: 40 },
  ],
  month: [{ key: 5, count: 90 }],
  classKey: [
    { key: 212, count: 80, taxon: { scientificName: 'Aves' } },
    { key: 359, count: 10, taxon: { scientificName: 'Mammalia' } },
  ],
  datasetKey: [
    { key: 'one', count: 60, dataset: { title: 'Bird survey' } },
    { key: 'two', count: 30 },
  ],
};

describe('loadAreaSummary', () => {
  it('asks for present records only, and sums up the answer', async () => {
    const calls = stubNetwork((url) => {
      if (url.pathname === '/data/tree.json')
        return { v: 1, generated: '', nodes: [{ k: 212, n: 'Aves', c: 'Birds', r: 'C' }] };
      if (!isGraphql(url)) return undefined;
      return 'iucnRedListCategory' in predicateOf(url)
        ? summaryAnswer({ speciesKey: [] }, 3)
        : summaryAnswer(FACETS, 25);
    });
    const summary = await loadAreaSummary(areaFilter(SHAPE, { taxonKeys: [1] }), new AbortController().signal);
    expect(summary).toMatchObject({
      records: 90,
      species: 25,
      threatened: 3,
      years: [
        [1999, 40],
        [2020, 50],
      ],
      groups: [
        { label: 'Birds', value: 80 },
        { label: 'Mammalia', value: 10 },
      ],
      datasets: [
        { label: 'Bird survey', value: 60, href: 'https://www.gbif.org/dataset/one' },
        { label: 'two', value: 30, href: 'https://www.gbif.org/dataset/two' },
      ],
    });
    expect(summary.months[4]).toBe(90);
    for (const url of calls.filter(isGraphql)) {
      expect(predicateOf(url)).toMatchObject({ occurrenceStatus: ['PRESENT'], taxonKey: ['1'] });
    }
  });

  it('keeps to the Red List categories already filtered by', async () => {
    const asked: (string[] | undefined)[] = [];
    stubNetwork((url) => {
      if (!isGraphql(url)) return undefined;
      asked.push(predicateOf(url)['iucnRedListCategory']);
      return summaryAnswer(FACETS, 7);
    });
    const vulnerable = await loadAreaSummary(areaFilter(SHAPE, { iucn: ['VU', 'LC'], year: [2000, 2001] }));
    expect(vulnerable.threatened).toBe(7);
    expect(asked).toContainEqual(['VU']);
    const safe = await loadAreaSummary(areaFilter(SHAPE, { iucn: ['LC'], year: [2000, 2002] }));
    expect(safe.threatened).toBe(0);
  });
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
    const overlap = speciesOverlap(first.counts, second.counts);
    expect([overlap.onlyFirst, overlap.both, overlap.onlySecond].map((part) => part.length)).toEqual([
      5000, 2500, 9500,
    ]);
    expect(overlap.similarity).toBeCloseTo(2500 / 17_000, 10);

    const equal = equalDraw([first, second])!;
    expect(equal.draw).toBe(15_000);
    // Of the second area's 24,000 records, a draw misses both of a species' two with this chance.
    const missed = (9000 / 24_000) * (8999 / 23_999);
    expect(equal.species[0]).toBe(7500);
    expect(equal.species[1]).toBeCloseTo(12_000 * (1 - missed), 3);
  });
});

it('names species GBIF gave only keys for', async () => {
  stubNetwork((url) => {
    if (url.pathname === '/data/names.json') return undefined;
    return url.pathname === '/v1/species/901' ? { key: 901, canonicalName: 'Erithacus rubecula' } : undefined;
  });
  const counts = [
    { name: '901', count: 5 },
    { name: '902', count: 4 },
  ];
  const rows = await namedSpecies(counts, new AbortController().signal);
  expect(rows.map((row) => row.scientificName)).toEqual(['Erithacus rubecula', 'Species 902']);
});

describe('speciesOverlap', () => {
  const first = [
    { name: 'a', count: 9 },
    { name: 'b', count: 5 },
    { name: 'c', count: 1 },
  ];
  const second = [
    { name: 'c', count: 20 },
    { name: 'b', count: 2 },
    { name: 'd', count: 1 },
  ];

  it('parts the species into shared and not, by records together', () => {
    expect(speciesOverlap(first, second)).toEqual({
      onlyFirst: [{ name: 'a', count: 9 }],
      both: [
        { name: 'c', count: 21 },
        { name: 'b', count: 7 },
      ],
      onlySecond: [{ name: 'd', count: 1 }],
      similarity: 0.5,
    });
  });

  it('finds nothing alike in two empty areas', () => {
    expect(speciesOverlap([], []).similarity).toBe(0);
  });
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
