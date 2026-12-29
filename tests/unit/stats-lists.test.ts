/** Analyse's species lists, the Stats tab's charts' counts and its words. */
import type { OccurrenceFilter } from '~/lib/gbif';
import { recordsOverTime } from '~/lib/stats/recordsOverTime';
import {
  nearbySpecies,
  speciesNewSince,
  speciesNotSince,
  threatenedSpecies,
  TooManySpeciesError,
  yearsRecorded,
} from '~/lib/stats/speciesLists';
import { speciesFoundText } from '~/lib/stats/wording';
import { facets, predicateOf, predicatesOf, searchFacets, stubNetwork } from './helpers/network';

const ROBIN = 2492462;
const CROW = 2482492;
const FOX = 5219243;
const OAK = 2878688;
/** GRIIS lists the rabbit as introduced to Britain. */
const RABBIT = 2436940;
const THIS_YEAR = new Date().getFullYear();
const { signal } = new AbortController();
/** A place with its own geometry, so no test is answered from another's cached requests. */
let placeNumber = 0;
const newPlace = (filter: OccurrenceFilter = {}): OccurrenceFilter => ({
  ...filter,
  geometry: `POLYGON${++placeNumber}`,
});

const AROUND = ['POLYGON around', 'POLYGON beside'];

afterEach(() => vi.unstubAllGlobals());

describe('nearbySpecies', () => {
  it('lists what the areas around hold often and the place lacks, from one request', async () => {
    const calls = stubNetwork(() =>
      searchFacets([
        [
          'speciesKey',
          [
            [ROBIN, 60],
            [CROW, 10],
            [RABBIT, 9],
          ],
        ],
        ['speciesKey', [[ROBIN, 5]]],
      ]),
    );
    expect(await nearbySpecies(newPlace(), AROUND, signal)).toEqual([{ key: CROW, records: 10 }]);
    expect(calls).toHaveLength(1);
    const variables = calls[0]!.searchParams.get('variables')!;
    expect(AROUND.every((outline) => variables.includes(outline))).toBe(true);
  });

  it('gives up on a place with too many species rather than compare part of them', async () => {
    const tooMany = Array.from({ length: 200_000 }, (_unused, index): [number, number] => [index, 20]);
    stubNetwork(() =>
      searchFacets([
        ['speciesKey', tooMany],
        ['speciesKey', []],
      ]),
    );
    await expect(nearbySpecies(newPlace(), AROUND, signal)).rejects.toThrow(TooManySpeciesError);
  });
});

describe('lists split at a year', () => {
  const answer = () =>
    searchFacets([
      [
        'speciesKey',
        [
          [ROBIN, 12],
          [RABBIT, 5],
          [FOX, 4],
        ],
      ],
      [
        'speciesKey',
        [
          [CROW, 11],
          [ROBIN, 9],
          [OAK, 4],
        ],
      ],
    ]);

  it('finds what was recorded before and not since, whatever dates are filtered to', async () => {
    const calls = stubNetwork(answer);
    const place = newPlace({ eventDate: '2020-01-01,*', year: [2020, 2021] });
    expect(await speciesNotSince(place, 2016, signal)).toEqual([{ key: RABBIT, records: 5 }]);
    expect(calls).toHaveLength(1);
    const searches = predicatesOf(calls[0]!);
    expect(searches.map(({ year }) => year)).toEqual([['1000,2016'], [`2017,${THIS_YEAR}`]]);
    expect(searches.some((search) => 'eventDate' in search)).toBe(false);
  });

  it('finds what is new since, from the request the other list made', async () => {
    const calls = stubNetwork(answer);
    const place = newPlace();
    const lists = [speciesNotSince(place, 2016, signal), speciesNewSince(place, 2016, signal)];
    expect((await Promise.all(lists))[1]).toEqual([{ key: CROW, records: 11 }]);
    expect(calls).toHaveLength(1);
  });
});

describe('threatenedSpecies', () => {
  const answer = (country: string | undefined) => () =>
    searchFacets([
      ['countryCode', country ? [[country, 9]] : []],
      ['speciesKey', []],
      ['speciesKey', [[RABBIT, 65]]],
      ['speciesKey', [[CROW, 2]]],
    ]);

  it('lists the worst off first, without those introduced to the country', async () => {
    const calls = stubNetwork(answer('GB'));
    expect(await threatenedSpecies(newPlace(), signal)).toEqual({
      species: [{ key: CROW, records: 2, category: 'VU' }],
      country: 'GB',
    });
    const searches = predicatesOf(calls[0]!);
    expect(searches.map(({ iucnRedListCategory }) => iucnRedListCategory)).toEqual([undefined, ['CR'], ['EN'], ['VU']]);
    expect(searches[1]!['basisOfRecord']).not.toContain('PRESERVED_SPECIMEN');
  });

  it('keeps every one at sea', async () => {
    stubNetwork(answer(undefined));
    const { species } = await threatenedSpecies(newPlace(), signal);
    expect(species.map(({ key }) => key)).toEqual([RABBIT, CROW]);
  });

  it('keeps to the filters’ own categories and kinds of record', async () => {
    const calls = stubNetwork(() =>
      searchFacets([
        ['countryCode', []],
        ['speciesKey', [[CROW, 2]]],
      ]),
    );
    const place = newPlace({ iucn: ['VU', 'LC'], basisOfRecord: ['HUMAN_OBSERVATION'] });
    expect((await threatenedSpecies(place, signal)).species).toEqual([{ key: CROW, records: 2, category: 'VU' }]);
    const [, ...searches] = predicatesOf(calls[0]!);
    expect(searches).toHaveLength(1);
    expect(searches[0]).toMatchObject({ iucnRedListCategory: ['VU'], basisOfRecord: ['HUMAN_OBSERVATION'] });
  });

  it.each<OccurrenceFilter>([{ basisOfRecord: ['PRESERVED_SPECIMEN'] }, { iucn: ['LC'] }])(
    'has none, and asks for none, when the filters leave no such record: %o',
    async (filter) => {
      const calls = stubNetwork(answer('GB'));
      expect(await threatenedSpecies(newPlace(filter), signal)).toEqual({ species: [], country: undefined });
      expect(calls).toHaveLength(0);
    },
  );
});

describe('yearsRecorded', () => {
  it('gives each species’ first and last years from one request, leaving out one with no dates', async () => {
    const years = [2004, 1998, 2013].map((key) => ({ key, count: 3 }));
    const calls = stubNetwork(() => ({
      data: {
        occurrenceSearch: {
          facet: {
            speciesKey: [
              { key: String(CROW), count: 9, occurrences: { facet: { year: years } } },
              { key: String(ROBIN), count: 2, occurrences: { facet: { year: [] } } },
            ],
          },
        },
      },
    }));
    const found = await yearsRecorded(newPlace({ year: [2020, 2020] }), [CROW, ROBIN], signal);
    expect(found).toEqual(new Map([[CROW, { first: 1998, last: 2013 }]]));
    expect(calls).toHaveLength(1);
    expect(predicateOf(calls[0]!)).toMatchObject({ speciesKey: [String(CROW), String(ROBIN)] });
    expect(predicateOf(calls[0]!)).not.toHaveProperty('year');
  });
});

describe('recordsOverTime', () => {
  it('orders the years and fills the months', async () => {
    const years = facets(9, 'YEAR', [
      [2020, 6],
      [1990, 3],
    ]);
    const months = facets(9, 'MONTH', [[2, 9]]);
    stubNetwork(() => ({ ...years, facets: [...years.facets, ...months.facets] }));
    const found = await recordsOverTime(newPlace(), signal);
    expect(found.years).toEqual([
      [1990, 3],
      [2020, 6],
    ]);
    expect(found.months).toEqual([0, 9, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
  });

  it('copes with records that have no dates', async () => {
    stubNetwork(() => ({ ...facets(9, 'YEAR', []), facets: [] }));
    expect((await recordsOverTime(newPlace(), signal)).years).toEqual([]);
  });
});

it('says what was found, and never how many there might be', () => {
  expect(speciesFoundText({ found: 6572, step: 3 })).toBe('6,572 species found so far. More are likely.');
  expect(speciesFoundText({ found: 4, step: 0 })).toBe('4 species found so far.');
  expect(speciesFoundText({ found: 0, step: 0 })).toBe('No species recorded since 1990.');
});
