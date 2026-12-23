/** The Stats tab's species lists, its charts' counts and its words. */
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
import { neighbouringCells } from '~/lib/stats/surroundings';
import { speciesFoundText } from '~/lib/stats/wording';
import { facets, stubNetwork } from './helpers/network';

const ROBIN = 2492462;
const CROW = 2482492;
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

/** A hexagon about the equator, 2° across. */
const RING: [number, number][] = [0, 60, 120, 180, 240, 300, 0].map((angle) => [
  Math.cos((angle * Math.PI) / 180),
  Math.sin((angle * Math.PI) / 180),
]);

afterEach(() => vi.unstubAllGlobals());

describe('neighbouringCells', () => {
  it('outlines the six cells that share an edge', () => {
    const cells = neighbouringCells(RING);
    expect(cells).toHaveLength(6);
    // The one across the first edge has its corner two apothems along.
    expect(cells[0]).toContain('2.5 0.86');
    expect(new Set(cells).size).toBe(6);
  });

  it('leaves out cells past the map’s edge, and has none for a cell cut off there', () => {
    const polar = RING.map(([lng, lat]): [number, number] => [lng, lat / 10 + 84.9]);
    expect(neighbouringCells(polar).length).toBeLessThan(6);
    expect(neighbouringCells(RING.slice(1))).toEqual([]);
  });
});

describe('nearbySpecies', () => {
  it('lists what the cells around hold and the cell lacks', async () => {
    const calls = stubNetwork((url) =>
      url.searchParams.getAll('geometry').length > 1
        ? facets(90, 'SPECIES_KEY', [
            [ROBIN, 60],
            [CROW, 30],
          ])
        : facets(5, 'SPECIES_KEY', [[ROBIN, 5]]),
    );
    expect(await nearbySpecies(newPlace(), RING, signal)).toEqual([{ key: CROW, records: 30 }]);
    expect(calls[0]!.searchParams.get('facetMincount')).toBe('10');
  });

  it('asks nothing of the cell when nothing is around it', async () => {
    const calls = stubNetwork(() => ({ ...facets(0, 'SPECIES_KEY', []), facets: [] }));
    const shifted = RING.map(([lng, lat]): [number, number] => [lng + 20, lat]);
    expect(await nearbySpecies(newPlace(), shifted, signal)).toEqual([]);
    expect(calls).toHaveLength(1);
  });

  it('gives up on a place with too many species, a page at a time', async () => {
    const calls = stubNetwork((url) => {
      const offset = Number(url.searchParams.get('facetOffset') ?? 0);
      return facets(
        1,
        'SPECIES_KEY',
        Array.from({ length: 1000 }, (_unused, index) => [offset + index + 1, 20]),
      );
    });
    await expect(speciesNotSince(newPlace(), 2000, signal)).rejects.toThrow(TooManySpeciesError);
    expect(calls).toHaveLength(15);
  });
});

describe('lists split at a year', () => {
  const answer = (url: URL) =>
    url.searchParams.get('year') === '1000,2016'
      ? facets(20, 'SPECIES_KEY', [
          [ROBIN, 12],
          [RABBIT, 8],
        ])
      : facets(20, 'SPECIES_KEY', [
          [CROW, 11],
          [ROBIN, 9],
        ]);

  it('finds what was recorded before and not since, whatever dates are filtered to', async () => {
    const calls = stubNetwork(answer);
    const place = newPlace({ eventDate: '2020-01-01,*', year: [2020, 2021] });
    expect(await speciesNotSince(place, 2016, signal)).toEqual([{ key: RABBIT, records: 8 }]);
    expect(calls.map((url) => url.searchParams.get('year'))).toEqual(['1000,2016', `2017,${THIS_YEAR}`]);
    expect(calls.some((url) => url.searchParams.has('eventDate'))).toBe(false);
    expect(calls.map((url) => url.searchParams.get('facetMincount'))).toEqual(['5', null]);
  });

  it('finds what is new since', async () => {
    stubNetwork(answer);
    expect(await speciesNewSince(newPlace(), 2016, signal)).toEqual([{ key: CROW, records: 11 }]);
  });

  it('skips a list no longer wanted', async () => {
    const calls = stubNetwork(answer);
    await expect(speciesNewSince(newPlace(), 2016, AbortSignal.abort())).rejects.toThrow('aborted');
    expect(calls).toHaveLength(0);
  });
});

describe('threatenedSpecies', () => {
  const answer = (country: string | undefined) => (url: URL) => {
    if (url.searchParams.has('facet', 'country')) return facets(9, 'COUNTRY', country ? [[country, 9]] : []);
    const category = url.searchParams.get('iucnRedListCategory');
    return facets(9, 'SPECIES_KEY', category === 'EN' ? [[RABBIT, 65]] : category === 'VU' ? [[CROW, 2]] : []);
  };

  it('lists the worst off first, without those introduced to the country', async () => {
    const calls = stubNetwork(answer('GB'));
    expect(await threatenedSpecies(newPlace(), signal)).toEqual({
      species: [{ key: CROW, records: 2, category: 'VU' }],
      country: 'GB',
    });
    expect(calls[0]!.searchParams.getAll('basisOfRecord')).not.toContain('PRESERVED_SPECIMEN');
  });

  it('keeps every one at sea', async () => {
    stubNetwork(answer(undefined));
    const { species } = await threatenedSpecies(newPlace(), signal);
    expect(species.map(({ key }) => key)).toEqual([RABBIT, CROW]);
  });

  it('keeps to the filters’ own categories and kinds of record', async () => {
    const calls = stubNetwork(answer('GB'));
    await threatenedSpecies(newPlace({ iucn: ['VU', 'LC'], basisOfRecord: ['HUMAN_OBSERVATION'] }), signal);
    expect(calls[0]!.searchParams.getAll('iucnRedListCategory')).toEqual(['VU']);
    expect(calls[0]!.searchParams.getAll('basisOfRecord')).toEqual(['HUMAN_OBSERVATION']);
  });

  it('has none among specimens alone', async () => {
    const calls = stubNetwork(answer('GB'));
    const specimens = newPlace({ basisOfRecord: ['PRESERVED_SPECIMEN'] });
    expect(await threatenedSpecies(specimens, signal)).toEqual({ species: [], country: undefined });
    expect(calls).toHaveLength(0);
  });
});

describe('yearsRecorded', () => {
  it('gives the first and last years', async () => {
    stubNetwork(() =>
      facets(9, 'YEAR', [
        [2004, 5],
        [1998, 3],
        [2013, 1],
      ]),
    );
    expect(await yearsRecorded(newPlace({ year: [2020, 2020] }), CROW, signal)).toEqual({ first: 1998, last: 2013 });
  });

  it('is null when no record has a year', async () => {
    stubNetwork(() => ({ ...facets(9, 'YEAR', []), facets: [] }));
    expect(await yearsRecorded(newPlace(), CROW, signal)).toBeNull();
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
  expect(speciesFoundText({ title: 'All life', found: 6572, step: 3 })).toBe(
    '6,572 species found so far. More are likely.',
  );
  expect(speciesFoundText({ title: 'Birds', found: 4, step: 0 })).toBe('4 species found so far.');
  expect(speciesFoundText({ title: 'Birds', found: 0, step: 0 })).toBe('No species recorded since 1990.');
});
