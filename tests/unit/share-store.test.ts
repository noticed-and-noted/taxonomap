// @vitest-environment jsdom
/** The share card's store: the shape it remembers, the words for each mode, the file name and the GIF's steps. */
import type { TaxonInfo } from '~/stores/taxon';
import { EMPTY } from '~/lib/map/style';
import { DEFAULT_CUSTOM_SIZE } from '~/lib/share/compose';
import { memoryStorage } from './helpers/storage';
import { openAddress } from './helpers/stores';

const lookup = vi.hoisted(() => ({ taxon: null as TaxonInfo | null }));

vi.mock('~/stores/taxon', async (importOriginal) => ({
  ...(await importOriginal<typeof import('~/stores/taxon')>()),
  lookupTaxon: async () => lookup.taxon,
}));

// The species' lead photo: none found, or the lookup failing.
const leadPhotos = vi.hoisted(() => ({ fails: false }));
vi.mock('~/lib/species/groups', async (importOriginal) => ({
  ...(await importOriginal<typeof import('~/lib/species/groups')>()),
  photosForTaxon: async () => {
    if (leadPhotos.fails) throw new Error('offline');
    return { images: new Map(), names: new Map(), commonNames: new Map() };
  },
}));

// The record open in Explore's list, one named to no taxon, or GBIF failing to send it.
const openRecord = vi.hoisted(() => ({ fails: false, isUnnamed: false }));
// The country facet over Near me's area: its top country's code, none, or GBIF failing.
const areaCountry = vi.hoisted(() => ({ code: 'EG' as string | null, fails: false }));
vi.mock('~/lib/gbif', async (importOriginal) => ({
  ...(await importOriginal<typeof import('~/lib/gbif')>()),
  getOccurrence: async (key: number) => {
    if (openRecord.fails) throw new Error('offline');
    if (openRecord.isUnnamed) return { key };
    return { key, speciesKey: 5, scientificName: 'Hirundo rustica Linnaeus, 1758', species: 'Hirundo rustica' };
  },
  occurrenceFacets: async () => {
    if (areaCountry.fails) throw new Error('offline');
    return { count: 0, facets: { country: areaCountry.code ? [{ name: areaCountry.code, count: 3 }] : [] } };
  },
}));

const SWALLOW: TaxonInfo = { key: 5, scientificName: 'Hirundo rustica', commonName: 'barn swallow', rank: 'SPECIES' };
const NO_COMMON_NAME: TaxonInfo = { key: 6, scientificName: 'Hirundo neoxena', rank: 'SPECIES' };

/** Fresh stores for a URL, as a page load would give. */
async function loadAt(search: string) {
  await openAddress(`/${search}`);
  const { $taxa } = await import('~/stores/taxon');
  // Kept in use: a second after its last use the store lets go, and the next read would clear the taxa a test set.
  $taxa.listen(() => {});
  // The mocked module outlives the reset, so its taxa carry over unless cleared.
  $taxa.set([]);
  return {
    ...(await import('~/stores/share')),
    ...(await import('~/stores/taxon')),
    ...(await import('~/stores/near')),
    ...(await import('~/stores/analyse')),
    ...(await import('~/stores/spread')),
    ...(await import('~/stores/migration')),
    ...(await import('~/stores/share-bars')),
  };
}

beforeEach(() => {
  vi.stubGlobal('localStorage', memoryStorage());
  lookup.taxon = SWALLOW;
});
afterEach(() => vi.unstubAllGlobals());

describe('$shareBlockedReason', () => {
  it.each([
    ['', null],
    ['?near=1', 'Choose an area to share this view'],
    ['?near=1&at=51.507,-0.128', null],
    ['?analyse=1', 'Choose a species to share this view'],
    ['?analyse=1&ak=5', null],
  ])('at "%s" is %s', async (search, reason) => {
    expect((await loadAt(search)).$shareBlockedReason.get()).toBe(reason);
  });
});

describe('the shape', () => {
  it('starts landscape, remembers a pick and ignores a stored value it does not know', async () => {
    let stores = await loadAt('');
    expect(stores.$shareShape.get()).toBe('landscape');
    stores.setShareShape('portrait');
    expect(stores.$shareShape.get()).toBe('portrait');
    stores = await loadAt('');
    expect(stores.$shareShape.get()).toBe('portrait');

    localStorage.setItem(stores.SHARE_SHAPE_KEY, 'round');
    expect((await loadAt('')).$shareShape.get()).toBe('landscape');
  });
});

describe('the custom size', () => {
  it('starts at the default, remembers a size set and reads back only a size it can use', async () => {
    let stores = await loadAt('');
    expect(stores.$shareCustomSize.get()).toEqual(DEFAULT_CUSTOM_SIZE);
    stores.setShareCustomSize({ width: 800, height: 600 });
    stores = await loadAt('');
    expect(stores.$shareCustomSize.get()).toEqual({ width: 800, height: 600 });

    localStorage.setItem('share-custom-size', '9000xwide');
    expect((await loadAt('')).$shareCustomSize.get()).toEqual({ width: 4000, height: DEFAULT_CUSTOM_SIZE.height });
  });

  it('keeps the size for the visit when storage is blocked', async () => {
    const blocked = () => {
      throw new DOMException('blocked', 'SecurityError');
    };
    vi.stubGlobal('localStorage', { getItem: blocked, setItem: blocked });
    const stores = await loadAt('');
    expect(stores.$shareCustomSize.get()).toEqual(DEFAULT_CUSTOM_SIZE);
    stores.setShareCustomSize({ width: 500, height: 500 });
    expect(stores.$shareCustomSize.get()).toEqual({ width: 500, height: 500 });
  });
});

describe('shareWords in Explore', () => {
  it('calls the unfiltered map all recorded life, crediting the basemap', async () => {
    const stores = await loadAt('?base=satellite');
    await expect(stores.shareWords()).resolves.toEqual({
      title: 'All recorded life',
      subtitle: '',
      credit: stores.BASEMAP_CREDITS.satellite,
    });
  });

  it("titles one taxon by its common name, or its scientific name in italic, over the filters' pills", async () => {
    const stores = await loadAt('?photo=1');
    stores.$taxa.set([SWALLOW]);
    expect(await stores.shareWords()).toMatchObject({
      title: 'Barn swallow',
      scientificName: 'Hirundo rustica',
      subtitle: 'Has photo',
    });
    stores.$taxa.set([NO_COMMON_NAME]);
    expect(await stores.shareWords()).toMatchObject({ title: 'Hirundo neoxena', italicTitle: true });
  });

  it("titles a shared record by its species' name, or keeps Explore's words when it can't be looked up", async () => {
    const stores = await loadAt('?record=42');
    stores.openShare(42);
    expect(await stores.shareWords()).toMatchObject({ title: 'Barn swallow record', subtitle: '' });
    lookup.taxon = null;
    expect((await stores.shareWords()).title).toBe('Hirundo rustica record');
    openRecord.fails = true;
    expect((await stores.shareWords()).title).toBe('All recorded life');
    openRecord.fails = false;
  });

  it('titles a shared record named to no taxon plainly', async () => {
    const stores = await loadAt('?record=42');
    stores.openShare(42);
    openRecord.isUnnamed = true;
    expect((await stores.shareWords()).title).toBe('Record');
    openRecord.isUnnamed = false;
  });

  it("starts the card's speed at Analyse's Playback until one is picked, then remembers it, never changing Playback", async () => {
    let stores = await loadAt('?apl=fast');
    stores.openShare();
    expect(stores.$shareSpeed.get()).toBe('fast');
    stores.setShareSpeed('slow');
    expect(stores.$analysePlayback.get()).toBe('fast');
    stores.closeShare();
    stores = await loadAt('?apl=fast');
    stores.openShare();
    expect(stores.$shareSpeed.get()).toBe('slow');
  });

  it("opens the map's share on the record open on the page, but not in Analyse, which lists none", async () => {
    let stores = await loadAt('?record=42');
    stores.openMapShare();
    expect(stores.$shareRecord.get()).toBe(42);
    stores.closeShare();
    stores = await loadAt('?analyse=1&ak=5&record=42');
    stores.openMapShare();
    expect(stores.$shareRecord.get()).toBeNull();
  });

  it('toggles the share card from its button, but not while there is nothing to share', async () => {
    let stores = await loadAt('');
    stores.toggleMapShare();
    expect(stores.$shareOpen.get()).toBe(true);
    stores.toggleMapShare();
    expect(stores.$shareOpen.get()).toBe(false);
    stores = await loadAt('?near=1');
    stores.toggleMapShare();
    expect(stores.$shareOpen.get()).toBe(false);
  });

  it('adds "in this hex" to the title for a hex picked, upright', async () => {
    const stores = await loadAt('');
    stores.$taxa.set([NO_COMMON_NAME]);
    const words = await stores.shareWords();
    expect(stores.inThisHex(words)).toMatchObject({ title: 'Hirundo neoxena in this hex', italicTitle: false });
  });

  it('lists several taxa by their names', async () => {
    const stores = await loadAt('');
    stores.$taxa.set([SWALLOW, NO_COMMON_NAME]);
    expect((await stores.shareWords()).title).toBe('barn swallow, Hirundo neoxena');
  });
});

describe("shareWords on the image's own basemap", () => {
  it("credits it in place of the page's", async () => {
    const stores = await loadAt('');
    expect((await stores.shareWords('satellite')).credit).toBe(stores.BASEMAP_CREDITS.satellite);
  });
});

describe('shareWords in Near me', () => {
  it('names the country, then the records inside the radius, the radius and a this-month filter', async () => {
    const stores = await loadAt('?near=1&at=30.04,31.24&r=5&month=1');
    expect(await stores.shareWords()).toMatchObject({
      title: 'Records in Egypt',
      subtitle: '5 km radius · This month, any year',
    });
    stores.$nearTotal.set(1234);
    stores.$nearThisMonth.set(false);
    expect((await stores.shareWords()).subtitle).toBe('1.2K records · 5 km radius');
  });

  it('says nearby before an area is chosen', async () => {
    const stores = await loadAt('?near=1');
    expect((await stores.shareWords()).title).toBe('Records nearby');
  });

  it('says nearby when there is no country to name', async () => {
    const stores = await loadAt('?near=1&at=0,-160&r=5');
    areaCountry.code = 'ZZ';
    expect((await stores.shareWords()).title).toBe('Records nearby');
    areaCountry.code = null;
    expect((await stores.shareWords()).title).toBe('Records nearby');
    areaCountry.fails = true;
    expect((await stores.shareWords()).title).toBe('Records nearby');
    Object.assign(areaCountry, { code: 'EG', fails: false });
  });
});

describe('shareWords in Analyse', () => {
  it('names the species for the panel, with its years', async () => {
    const stores = await loadAt('?analyse=1&ak=5&ayr=2001-2010');
    expect(await stores.shareWords()).toMatchObject({
      title: 'Barn swallow',
      scientificName: 'Hirundo rustica',
      subtitle: '',
      featured: {
        name: 'Barn swallow',
        isScientific: false,
        scientificName: 'Hirundo rustica',
        photo: null,
        details: [{ label: 'Years', value: '2001–2010' }],
      },
    });
  });

  it('falls back to the key for a species it cannot look up, and does without a photo it cannot find', async () => {
    lookup.taxon = null;
    leadPhotos.fails = true;
    const stores = await loadAt('?analyse=1&ak=5&av=spread&ayr=2001-2010');
    expect(await stores.shareWords()).toMatchObject({
      title: 'Species 5',
      featured: { name: 'Species 5', photo: null, details: [{ label: 'Years', value: '2001–2010' }] },
    });
    leadPhotos.fails = false;
  });

  it('names a species from the starting list as the list does, with no lookup', async () => {
    lookup.taxon = null;
    const stores = await loadAt('?analyse=1&ak=9515886&av=spread&ayr=2001-2010');
    expect(await stores.shareWords()).toMatchObject({ title: 'Barn swallow', scientificName: 'Hirundo rustica' });
  });

  it('is the Explore words before a species is picked', async () => {
    const stores = await loadAt('?analyse=1');
    expect(stores.$shareMakesGif.get()).toBe(false);
    expect((await stores.shareWords()).title).toBe('All recorded life');
  });
});

describe('withTitle', () => {
  it("sets the viewer's own title upright, and keeps the map's when blank or unchanged", async () => {
    const { withTitle } = await loadAt('');
    const words = { title: 'Hirundo neoxena', italicTitle: true, subtitle: 'Has photo', credit: '' };
    expect(withTitle(words, ' My swallows ')).toEqual({ ...words, title: 'My swallows', italicTitle: false });
    expect(withTitle(words, '  ')).toBe(words);
    expect(withTitle(words, 'Hirundo neoxena')).toBe(words);
  });
});

describe('topSpeciesFilter', () => {
  it("is the map's records in the area shown, or Near me's radius and month", async () => {
    let stores = await loadAt('?photo=1');
    expect(stores.topSpeciesFilter('area')).toEqual({ hasImage: true, geometry: 'area' });
    stores = await loadAt('?near=1&at=51.500,-0.100&r=5&month=1');
    const near = stores.topSpeciesFilter('area');
    expect(near.geometry).toMatch(/^POLYGON/);
    expect(near.month).toBe(new Date().getMonth() + 1);
    stores = await loadAt('?near=1&at=51.500,-0.100&r=5');
    expect(stores.topSpeciesFilter('area').month).toBeUndefined();
  });
});

describe('filtersOneSpecies', () => {
  it('is true for one taxon at species rank or below, and false for a genus or several', async () => {
    const stores = await loadAt('');
    expect(stores.filtersOneSpecies()).toBe(false);
    stores.$taxa.set([{ ...SWALLOW, rank: 'SUBSPECIES' }]);
    expect(stores.filtersOneSpecies()).toBe(true);
    stores.$taxa.set([{ ...SWALLOW, rank: 'GENUS' }]);
    expect(stores.filtersOneSpecies()).toBe(false);
    stores.$taxa.set([SWALLOW, NO_COMMON_NAME]);
    expect(stores.filtersOneSpecies()).toBe(false);
  });
});

describe('shareFileName', () => {
  it("slugs the title, adding Analyse's view", async () => {
    let stores = await loadAt('');
    expect(stores.shareFileName('Records within 5 km', 'png')).toBe('taxonomap-records-within-5-km.png');
    stores = await loadAt('?analyse=1&ak=5&av=spread');
    expect(stores.shareFileName('Barn swallow', 'gif')).toBe('taxonomap-barn-swallow-spread.gif');
  });
});

describe('currentShareFrame', () => {
  it("is the map's hexes as the page draws them, or Spread's cells for its year", async () => {
    let stores = await loadAt('?photo=1');
    expect(stores.currentShareFrame()).toEqual({
      kind: 'hexes',
      tiles: { filter: { hasImage: true }, baseline: null },
      recordScale: null,
      peak: null,
      minRecords: null,
    });

    stores = await loadAt('?analyse=1&ak=5&av=spread&ayr=2001-2003');
    stores.$loadedSpreadCells.set({
      tiles: [],
      hexes: new Map(),
      firstYears: new Map(),
      countsBefore: new Map(),
      countsByYear: new Map(),
    });
    expect(stores.currentShareFrame()).toMatchObject({ kind: 'spread', cells: { type: 'FeatureCollection' } });
  });

  it("is Spread's empty cells while they load", async () => {
    const stores = await loadAt('?analyse=1&ak=5&av=spread');
    expect(stores.currentShareFrame()).toEqual({ kind: 'spread', cells: { type: 'FeatureCollection', features: [] } });
  });
});

describe('Dots', () => {
  const totals = { places: 384_700_000, records: 3_590_000_000, snapshot: '2026-12-01', share: 1, poles: [] };

  it('waits for the dots, then says how many there are', async () => {
    const stores = await loadAt('?dots=1');
    const { $dotsState } = await import('~/stores/dots');
    expect(stores.$shareBlockedReason.get()).toBe('The dots have not loaded yet');
    expect((await stores.shareWords()).subtitle).toBe('');
    expect(stores.currentShareFrame('light')).toEqual({ kind: 'dots', set: { name: 'all', share: 1, theme: 'light' } });
    $dotsState.set({ status: 'ready', name: 'all', totals: { ...totals, share: 0.5 } });
    expect(stores.$shareBlockedReason.get()).toBeNull();
    expect(await stores.shareWords()).toMatchObject({
      title: 'Every place life has been recorded',
      subtitle: '3.6B records at 384.7M places',
    });
    expect(stores.currentShareFrame()).toMatchObject({ set: { share: 0.5 } });
  });

  it('names the group shown', async () => {
    const stores = await loadAt('?dots=1&taxon=212');
    expect((await stores.shareWords()).title).toBe('Birds, everywhere they are recorded');
  });
});

describe('shareTimeline', () => {
  it('is null for a still', async () => {
    expect((await loadAt('')).shareTimeline()).toBeNull();
  });

  it("steps Migration's months, each frame loading its own month, leaving the page's month alone", async () => {
    const stores = await loadAt('?analyse=1&ak=5&am=4&amr=3');
    const timeline = stores.shareTimeline()!;
    expect(timeline.steps).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    expect(timeline.label(4)).toBe('April');
    // Until they are counted for the framing, the bars load, each under its month's letter.
    const caption = stores.stepCaption(timeline, 4);
    expect(caption.stepLabel).toBe('April');
    expect(caption.timeline).toMatchObject({ current: 3, isLoading: true, isStacked: false, isYearOnly: false });
    expect(caption.timeline!.bars.map((bar) => bar.label).join('')).toBe('JFMAMJJASOND');
    expect(caption.timeline!.bars[0]).toEqual({ value: 0, fresh: 0, label: 'J' });
    stores.$shareBars.set([{ value: 3, fresh: 0 }]);
    const counted = stores.shareTimeline()!;
    expect(counted.isLoading).toBe(false);
    expect(counted.bars.slice(0, 2)).toEqual([
      { value: 3, fresh: 0, label: 'J' },
      { value: 0, fresh: 0, label: 'F' },
    ]);
    // Counted, a frame writes its month's value under its name, in the words of the measure.
    expect(stores.stepCaption(counted, 1).stepValue).toBe('3 records');
    const frame = timeline.frameAt(7);
    expect(frame).toMatchObject({ kind: 'hexes', recordScale: null, minRecords: 3 });
    expect(frame.kind === 'hexes' && frame.tiles).toMatchObject({
      filter: { taxonKey: 5, months: [7] },
      baseline: null,
    });
    expect(stores.$analyseMonth.get()).toBe(4);
  });

  it("gives a frame its month's group baseline and its scale to an average month", async () => {
    const stores = await loadAt('?analyse=1&ak=5&ame=group');
    stores.$analyseGroup.set({ key: 212, name: 'bird' });
    stores.$migrationMonths.set({ species: [10, 30, ...Array(10).fill(20)], baseline: null, measure: 'species' });
    const timeline = stores.shareTimeline()!;
    const frame = timeline.frameAt(2);
    expect(frame.kind === 'hexes' && frame.tiles.baseline).toMatchObject({ taxonKey: 212, months: [2] });
    expect(frame.kind === 'hexes' && frame.recordScale).toBeCloseTo(20 / 30);
    stores.$shareBars.set([{ value: 0.25, fresh: 0 }]);
    expect(stores.stepCaption(stores.shareTimeline()!, 1).stepValue).toMatch(/ of its records$/);
  });

  it("steps Spread's years, each frame drawing its own year's cells, leaving the page's year alone", async () => {
    const stores = await loadAt('?analyse=1&ak=5&av=spread&ayr=2001-2003&ay=2002');
    const timeline = stores.shareTimeline()!;
    expect(timeline.steps).toEqual([2001, 2002, 2003]);
    expect(timeline.label(2003)).toBe('2003');
    expect(timeline.frameAt(2003)).toEqual({ kind: 'spread', cells: EMPTY });
    // Spread's first records stack each bar; the bars come once counted for the framing.
    expect(timeline).toMatchObject({ isLoading: true, isStacked: true, isYearOnly: false });
    expect(timeline.bars.map((bar) => bar.label)).toEqual(['2001', undefined, '2003']);
    expect(stores.migrationRecordScaleAt(3)).toBeNull();

    stores.$loadedSpreadCells.set({
      tiles: [],
      hexes: new Map(),
      firstYears: new Map(),
      countsBefore: new Map(),
      countsByYear: new Map(),
    });
    const frame = timeline.frameAt(2003);
    expect(frame).toMatchObject({ kind: 'spread', cells: { type: 'FeatureCollection' } });
    stores.$shareBars.set([{ value: 4, fresh: 1 }]);
    expect(stores.stepCaption(stores.shareTimeline()!, 2001).stepValue).toBe('about 4 cells');
    expect(frame.kind === 'spread' && frame.cells).not.toBe(EMPTY);
    expect(stores.$analyseYear.get()).toBe(2002);
  });
});
