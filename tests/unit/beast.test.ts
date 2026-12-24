/** Birthday Beast: what it searches, the order it draws in, the beast it picks and the words it says. */
import { drawBeast } from '~/lib/beast/draw';
import { hashOf, seedOf, shuffledBy } from '~/lib/beast/ranking';
import { beastFilter, reachesFrom } from '~/lib/beast/search';
import { loadSharedBeast } from '~/lib/beast/shared';
import { beastNames, kindOf, loadBeastSpecies, rarityOf } from '~/lib/beast/species';
import {
  beastLink,
  birthdayText,
  cardLines,
  daysInMonth,
  sharedSpeciesKey,
  shareText,
  sightingText,
  widenedText,
  withArticle,
} from '~/lib/beast/words';
import { filterToParams } from '~/lib/gbif';
import { facets, stubNetwork } from './helpers/network';

const groups = vi.hoisted(() => ({ commonNames: vi.fn(), resolveNames: vi.fn(), photosForKeys: vi.fn() }));
vi.mock('~/lib/species/groups', () => groups);
const loadNameIndex = vi.hoisted(() => vi.fn());
vi.mock('~/lib/data/name-index', () => ({ loadNameIndex }));

const BIRTHDAY = { month: 6, day: 14 };
const CARDIFF = { name: 'Cardiff', lat: 51.48161, lng: -3.17909 };
const HUMAN = 2_436_436;
const BY = 'http://creativecommons.org/licenses/by/4.0/';
const NO_DERIVATIVES = 'http://creativecommons.org/licenses/by-nd/4.0/';

interface World {
  /** The species each search finds, in the order the searches are made. */
  found: number[][];
  /** Species whose only photo is NoDerivatives. */
  unusable?: number[];
}

let nextKey = 0;

/** A GBIF where `found` lists what each widening search holds; keys are offset so tests don't share cached answers. */
function stubGbif({ found, unusable = [] }: World) {
  let searches = 0;
  return stubNetwork((url) => {
    const params = url.searchParams;
    if (url.pathname.startsWith('/v1/species/')) {
      return { key: 1, scientificName: 'Ardea cinerea Linnaeus', canonicalName: 'Ardea cinerea', class: 'Aves' };
    }
    const record = {
      key: 77,
      datasetKey: 'dataset',
      license: BY,
      year: 2021,
      countryCode: 'GB',
      decimalLatitude: 51.5,
      decimalLongitude: -3.2,
    };
    if (/^\/v1\/occurrence\/\d+$/.test(url.pathname)) return record;
    if (params.get('facet') === 'speciesKey')
      return facets(
        9,
        'SPECIES_KEY',
        (found[searches++] ?? []).map((key) => [key, 1]),
      );
    if (params.get('facet') === 'month')
      return facets(500, 'MONTH', [
        [3, 100],
        [7, 400],
      ]);
    const license = unusable.includes(Number(params.get('taxonKey'))) ? NO_DERIVATIVES : BY;
    const media = [{ type: 'StillImage', identifier: 'https://photos.example/1.jpg', creator: 'Ann', license }];
    return { count: 1, endOfRecords: true, results: [{ ...record, media }] };
  });
}

/** A place no other test has asked GBIF about. */
const newPlace = () => ({ name: 'Cardiff', lat: 51.48, lng: -3.18 - ++nextKey / 10 });
const signal = () => new AbortController().signal;

beforeEach(() => {
  loadNameIndex.mockResolvedValue(null);
  groups.commonNames.mockImplementation(async (keys: number[]) => new Map(keys.map((key) => [key, `Beast ${key}`])));
  groups.resolveNames.mockResolvedValue(new Map());
});

describe('the search', () => {
  it('asks for live animals on the day in any year, with a rounded area and a photo that may be shared', () => {
    const params = filterToParams(beastFilter(BIRTHDAY, CARDIFF, 10));
    expect(params).toMatchObject({ taxonKey: 1, month: 6, day: 14, basisOfRecord: ['HUMAN_OBSERVATION'] });
    expect(params['license']).toEqual(['CC0_1_0', 'CC_BY_4_0', 'CC_BY_NC_4_0']);
    expect(params['year']).toBeUndefined();
    expect(params['geometry']).toMatch(/^POLYGON/);
    expect(String(params['geometry'])).not.toMatch(/\.\d{3}/);
    expect(filterToParams(beastFilter(BIRTHDAY, CARDIFF, 'world'))['geometry']).toBeUndefined();
  });

  it('widens to the world, without circles that would cross a pole', () => {
    expect(reachesFrom(CARDIFF)).toEqual([10, 50, 200, 1000, 'world']);
    expect(reachesFrom({ ...CARDIFF, lat: -89.5 })).toEqual(['world']);
  });
});

describe('the ranking', () => {
  it('always gives one birthday and place the same order, and others another', () => {
    const keys = Array.from({ length: 50 }, (_unused, index) => index);
    const order = (seed: string) => shuffledBy(keys, seed, (key) => key);
    expect(order('6-14')).toEqual(order('6-14'));
    expect(order('6-14')).not.toEqual(order('6-15'));
    expect(shuffledBy([...keys].reverse(), '6-14', (key) => key)).toEqual(order('6-14'));
    expect(seedOf(BIRTHDAY, CARDIFF)).toBe('6-14@51.48,-3.18');
    expect(hashOf('')).toBeGreaterThanOrEqual(0);
  });

  it('gives every species a fair chance', () => {
    const wins = [0, 0, 0, 0];
    for (let day = 0; day < 2000; day++) wins[shuffledBy([0, 1, 2, 3], `day ${day}`, (key) => key)[0]!]!++;
    for (const count of wins) expect(count).toBeGreaterThan(400);
  });
});

describe('the draw', () => {
  it('finds a beast close by, with two others to guess between, and never a person', async () => {
    const calls = stubGbif({ found: [[HUMAN, 11, 12, 13, 14]] });
    const draw = await drawBeast(BIRTHDAY, newPlace(), signal());
    expect(draw!.beast).toMatchObject({
      scientificName: 'Ardea cinerea',
      isScientific: false,
      kind: 'Bird',
      records: 500,
      rarity: 'Legendary',
      peakMonth: 7,
      sighting: { year: 2021, countryCode: 'GB', reach: 10 },
    });
    expect(draw!.options).toHaveLength(3);
    expect(draw!.options.map(({ key }) => key)).toContain(draw!.beast.key);
    expect(draw!.options.map(({ key }) => key)).not.toContain(HUMAN);
    expect(calls.filter((url) => url.searchParams.get('facet') === 'speciesKey')).toHaveLength(1);
  });

  it('widens until a search has an animal with a photo a card may crop', async () => {
    stubGbif({ found: [[], [21], [22]], unusable: [21] });
    const draw = await drawBeast(BIRTHDAY, newPlace(), signal());
    expect(draw!.beast.key).toBe(22);
    expect(draw!.beast.sighting.reach).toBe(200);
    expect(draw!.options).toEqual([{ key: 22, name: 'Beast 22', isScientific: false }]);
  });

  it('puts species with a common name first, naming the rest scientifically when it can', async () => {
    stubGbif({ found: [[31, 32, 33]] });
    groups.commonNames.mockResolvedValue(new Map([[32, 'Grey Heron']]));
    groups.resolveNames.mockResolvedValue(new Map([[31, 'Parus major']]));
    const draw = await drawBeast(BIRTHDAY, newPlace(), signal());
    expect(draw!.beast.key).toBe(32);
    expect(draw!.options).toContainEqual({ key: 31, name: 'Parus major', isScientific: true });
    expect(draw!.options).toHaveLength(2);
  });

  it('comes back empty when the whole world has nothing', async () => {
    stubNetwork(() => ({ count: 0, results: [] }));
    expect(await drawBeast(BIRTHDAY, newPlace(), signal())).toBeNull();
  });
});

describe('the species', () => {
  it('has a tier for how often it is recorded', () => {
    expect([999, 1000, 10_000, 100_000, 1_000_000].map(rarityOf)).toEqual([
      'Legendary',
      'Epic',
      'Rare',
      'Uncommon',
      'Common',
    ]);
  });

  it('is named by the baked index, and looked up only when that has no name for it', async () => {
    loadNameIndex.mockResolvedValue(new Map([[61, { commonName: 'Osprey' }]]));
    groups.commonNames.mockClear();
    expect(await beastNames([61], signal())).toEqual(new Map([[61, 'Osprey']]));
    expect(groups.commonNames).not.toHaveBeenCalled();
    expect([...(await beastNames([61, 62], signal())).values()]).toEqual(['Osprey', 'Beast 62']);
  });

  it('has an everyday kind', () => {
    expect(kindOf({ class: 'Insecta' })).toBe('Insect');
    expect(kindOf({ class: 'Holothuroidea' })).toBe('Animal');
    expect(kindOf({ phylum: 'Chordata' })).toBe('Fish');
    expect(kindOf({ phylum: 'Porifera' })).toBe('Animal');
  });

  it('goes by its scientific name when it has no other', async () => {
    stubNetwork((url) =>
      url.pathname.startsWith('/v1/species/') ? { key: 41, scientificName: 'Aus bus L.' } : { count: 3, results: [] },
    );
    const species = await loadBeastSpecies(41, signal(), null);
    expect(species).toMatchObject({ name: 'Aus bus L.', isScientific: true, peakMonth: 1 });
  });
});

describe('a shared link', () => {
  it('opens on the species and its usual photo, or none if that fails', async () => {
    stubGbif({ found: [] });
    const photo = { licence: 'CC0' };
    groups.photosForKeys.mockResolvedValueOnce({ images: new Map([[51, photo]]) });
    expect(await loadSharedBeast(51, signal())).toMatchObject({ species: { name: 'Beast 51' }, photo });
    groups.photosForKeys.mockRejectedValueOnce(new Error('offline'));
    expect((await loadSharedBeast(52, signal())).photo).toBeNull();
  });

  it('names the species and nothing else', () => {
    const link = beastLink('https://app.taxonomap.com', 2480962);
    expect(link).toBe('https://app.taxonomap.com/beast/?species=2480962');
    expect(sharedSpeciesKey(new URL(link).search)).toBe(2480962);
    expect(sharedSpeciesKey('')).toBeNull();
    expect(sharedSpeciesKey('?species=0x10')).toBeNull();
  });
});

describe('the words', () => {
  const near = { year: 2021, distanceKm: 4.4, countryCode: 'GB', reach: 10 } as const;
  const far = { distanceKm: 1234.5, countryCode: 'MA', reach: 'world' } as const;
  const details = { birthday: BIRTHDAY, place: CARDIFF };

  it('knows its dates, leap day included', () => {
    expect(birthdayText(BIRTHDAY)).toBe('14 June');
    expect([2, 4, 12].map(daysInMonth)).toEqual([29, 30, 31]);
  });

  it('says when and where the animal was', () => {
    expect(sightingText(near, BIRTHDAY, CARDIFF)).toBe('14 June 2021, about 4 km from Cardiff');
    expect(sightingText({ ...near, distanceKm: 0.2 }, BIRTHDAY, CARDIFF)).toContain('less than 1 km from Cardiff');
    expect(sightingText(far, BIRTHDAY, CARDIFF)).toBe('14 June in Morocco, about 1,235 km from Cardiff');
  });

  it('owns up to a wider search', () => {
    expect(widenedText(near, BIRTHDAY, CARDIFF)).toBeNull();
    expect(widenedText({ ...near, reach: 200 }, BIRTHDAY, CARDIFF)).toMatch(/within 10 km .* up to 200 km away\.$/);
    expect(widenedText(far, BIRTHDAY, CARDIFF)).toMatch(/anywhere on Earth\.$/);
  });

  it('keeps the birthday and place off a card unless asked, but never the widened search', () => {
    expect(cardLines(near, null)).toEqual(['Really recorded on my birthday', 'Found within 10 km of my place']);
    expect(cardLines(far, null)).toEqual(['Really recorded on my birthday', 'Search widened to the whole world']);
    expect(cardLines({ ...near, reach: 1000 }, details)).toEqual([
      '14 June 2021, about 4 km from Cardiff',
      'Search widened to 1,000 km',
    ]);
  });

  it('introduces the beast', () => {
    expect(withArticle({ name: 'Emperor Moth', isScientific: false })).toBe('an Emperor Moth');
    expect(withArticle({ name: 'Ardea cinerea', isScientific: true })).toBe('Ardea cinerea');
    expect(shareText({ name: 'Grey Heron', isScientific: false, rarity: 'Rare' })).toBe(
      'My birthday beast is a Grey Heron (Rare). What’s yours?',
    );
  });
});
