/** Dealing a town's hand from GBIF's facets, and naming and picturing its cards. */
import { stubNetwork } from './helpers/network';
import { configureHttp } from '~/lib/gbif';
import { dealHand, HAND_SIZE, pickHand, TooFewSpeciesError } from '~/lib/turf-war/deal';
import { faceName, loadNames, loadPhotos } from '~/lib/turf-war/faces';
import { GROUPS } from '~/lib/turf-war/groups';
import { seededRandom } from '~/lib/turf-war/seed';
import { loadNameIndex } from '~/lib/data/name-index';
import { commonNames, photosForKeys, resolveNames } from '~/lib/species/groups';

vi.mock('~/lib/data/name-index', async (importOriginal) => ({
  ...(await importOriginal<typeof import('~/lib/data/name-index')>()),
  loadNameIndex: vi.fn(async () => null),
}));
vi.mock('~/lib/species/groups', () => ({ commonNames: vi.fn(), photosForKeys: vi.fn(), resolveNames: vi.fn() }));

const WHITBY = { name: 'Whitby', lat: 54.49, lng: -0.61 };
const HUMAN = 2436436;
const { signal } = new AbortController();

type Counts = [key: number, count: number][];

/** Ten species for the group whose first taxon is given: 1000 records, 500, 333 and so on, with a human and a one-off. */
function poolOf(taxon: number): Counts {
  const species = Array.from({ length: 10 }, (_unused, index): Counts[number] => [
    taxon * 100 + index,
    Math.round(1000 / (index + 1)),
  ]);
  return [[HUMAN, 9999], ...species, [taxon * 100 + 99, 1]];
}

const buckets = (counts: Counts) => counts.map(([key, count]) => ({ key: String(key), count }));

/** The flat values of one key in a GraphQL predicate. */
const valuesOf = (predicate: { predicates: { key?: string; values?: string[] }[] }, key: string) =>
  predicate.predicates.find((part) => part.key === key)?.values?.map(Number);

interface FakeTown {
  pool?: (taxon: number) => Counts | null;
  /** Records worldwide of the cards' species. */
  worldwide?: (keys: number[]) => Counts;
  /** Every card's records by month and year; null for none. */
  dates?: { month: unknown; year: unknown } | null;
}

/** GBIF for a town; by default its groups are full and every card is recorded in May and June from 1950. */
function stubTown({ pool = poolOf, worldwide = (keys) => keys.map((key) => [key, 50_000]), dates }: FakeTown = {}) {
  const dated = {
    month: buckets([
      [5, 3],
      [6, 3],
    ]),
    year: buckets([
      [1990, 4],
      [1950, 2],
    ]),
  };
  return stubNetwork((url) => {
    const variables = JSON.parse(url.searchParams.get('variables')!);
    if (variables.predicate) {
      const keys = valuesOf(variables.predicate, 'speciesKey')!;
      const facet = dates === undefined ? dated : dates;
      const speciesKey = facet && keys.map((key) => ({ key: String(key), occurrences: { facet } }));
      return { data: { occurrenceSearch: { facet: { speciesKey } } } };
    }
    const searches = Object.values(variables).map((predicate, index) => {
      const taxa = valuesOf(predicate as never, 'taxonKey');
      const counts = taxa ? pool(taxa[0]!) : worldwide(valuesOf(predicate as never, 'speciesKey')!);
      return [`search_${index}`, { facet: { speciesKey: counts && buckets(counts) } }];
    });
    return { data: Object.fromEntries(searches) };
  });
}

describe('dealHand', () => {
  it('deals seven species with one from every group, the same all day', async () => {
    const calls = stubTown();
    const hand = await dealHand(WHITBY, '2026-12-24', signal);
    expect(calls).toHaveLength(3);
    const again = await dealHand(WHITBY, '2026-12-24', signal);
    expect(hand.cards).toHaveLength(HAND_SIZE);
    expect(new Set(hand.cards.map((card) => card.group)).size).toBe(5);
    expect(hand.cards.map((card) => card.speciesKey)).not.toContain(HUMAN);
    expect(hand.cards.every((card) => card.facts.localRecords > 1)).toBe(true);
    expect(hand.cards[0]?.facts).toMatchObject({ worldRecords: 50_000, monthsSeen: 2, firstYear: 1950 });
    expect(hand.radiusKm).toBe(5);
    expect(hand.contests.toSorted()).toEqual(['allround', 'heritage', 'numbers', 'rarity', 'stamina']);
    expect(again).toEqual(hand);
    expect((await dealHand(WHITBY, '2026-12-25', signal)).cards).not.toEqual(hand.cards);
  });

  it('deals the same hand whatever order GBIF lists ties in', async () => {
    const tied = (taxon: number) =>
      Array.from({ length: 9 }, (_unused, index): Counts[number] => [taxon * 100 + index, 7]);
    stubTown({ pool: tied });
    const { cards } = await dealHand({ ...WHITBY, lat: 15 }, '2026-12-24', signal);
    configureHttp({}); // Forgets the answers it has cached.
    stubTown({ pool: (taxon) => tied(taxon).toReversed() });
    expect((await dealHand({ ...WHITBY, lat: 15 }, '2026-12-24', signal)).cards).toEqual(cards);
  });

  it('counts a species’ records here when GBIF gives no worldwide total', async () => {
    stubTown({ worldwide: () => [] });
    const { cards } = await dealHand({ ...WHITBY, lat: 10 }, '2026-12-24', signal);
    expect(cards.every(({ facts }) => facts.worldRecords === facts.localRecords)).toBe(true);
  });

  it.each([
    ['no month or year', { month: null, year: null }],
    ['none of the species', null],
  ])('scores lowest for time when GBIF’s dates hold %s', async (_what, dates) => {
    stubTown({ dates });
    const town = { ...WHITBY, lat: dates ? 11 : 12 };
    const { cards } = await dealHand(town, '2026-12-24', signal);
    expect(cards[0]).toMatchObject({ facts: { monthsSeen: 0, firstYear: null }, scores: { stamina: 1, heritage: 1 } });
  });

  it('looks further out where little is recorded, and gives up when there is still too little', async () => {
    const [birds] = GROUPS.birds.taxonKeys;
    stubTown({ pool: (taxon) => (taxon === birds ? poolOf(taxon).slice(0, 6) : null) });
    expect(await dealHand({ ...WHITBY, lat: 13 }, '2026-12-24', signal)).toMatchObject({ radiusKm: 50 });
    stubTown({ pool: () => [] });
    await expect(dealHand({ ...WHITBY, lat: 14 }, '2026-12-24', signal)).rejects.toBeInstanceOf(TooFewSpeciesError);
  });
});

it('picks a hand from a single species without repeating it', () => {
  const only = { speciesKey: 1, group: 'birds' as const, records: 3 };
  expect(pickHand([[only], []], seededRandom('x'))).toEqual([only]);
});

describe('faces', () => {
  it('names species from the index, then GBIF, with English names where there are any', async () => {
    vi.mocked(loadNameIndex).mockResolvedValueOnce(
      new Map([
        [1, { scientificName: 'Turdus merula', commonName: 'Common Blackbird' }],
        [5, { scientificName: 'Corvus corone', commonName: 'Carrion Crow' }],
      ]) as never,
    );
    vi.mocked(resolveNames).mockResolvedValueOnce(new Map([[2, 'Vulpes vulpes']]));
    vi.mocked(commonNames).mockResolvedValueOnce(new Map([[1, 'Blackbird']]));
    const faces = await loadNames([1, 2, 3, 5], signal);
    expect(resolveNames).toHaveBeenCalledWith([2, 3], signal);
    expect([1, 2, 3, 4, 5].map((key) => faceName(faces.get(key)))).toEqual([
      'Blackbird',
      'Vulpes vulpes',
      'Species 3',
      'Unknown species',
      'Carrion Crow',
    ]);
  });

  it('finds each species’ lead photo', async () => {
    const images = new Map();
    vi.mocked(photosForKeys).mockResolvedValueOnce({ images } as never);
    expect(await loadPhotos([1], signal)).toBe(images);
  });
});
