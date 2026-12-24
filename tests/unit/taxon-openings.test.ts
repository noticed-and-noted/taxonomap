// @vitest-environment jsdom
/** Where a search result can open: the choices, the richness map of a group, and opening it on the map. */
import { effectScope, nextTick, ref } from 'vue';
import type { NameHit, NameUsage } from '~/lib/gbif';
import { openingsFor } from '~/lib/openings';
import type { GroupTable } from '~/lib/richness/groupMaps';
import { GROUPS } from './helpers/group-maps';
import { memoryStorage } from './helpers/storage';
import { openAddress } from './helpers/stores';

const getSpecies = vi.fn<(key: number) => Promise<Partial<NameUsage>>>();
const recordsView = vi.fn();
let table: GroupTable = GROUPS;

vi.mock('~/lib/gbif', async (importOriginal) => ({
  ...(await importOriginal<typeof import('~/lib/gbif')>()),
  getSpecies: (key: number) => getSpecies(key),
}));
vi.mock('~/lib/richness/catalogue', async (importOriginal) => ({
  ...(await importOriginal<typeof import('~/lib/richness/catalogue')>()),
  loadCatalogue: async () => ({ table }),
}));
vi.mock('~/lib/map/taxonView', async (importOriginal) => ({
  ...(await importOriginal<typeof import('~/lib/map/taxonView')>()),
  recordsView: (...filter: unknown[]) => recordsView(...filter),
}));

const BIRDS: NameHit = { key: 212, scientificName: 'Aves', rank: 'CLASS', source: 'index' };
const ROBIN: NameHit = { key: 9, scientificName: 'Erithacus rubecula', rank: 'SPECIES', source: 'index' };

const stubWidth = (isWide: boolean) => vi.stubGlobal('matchMedia', () => ({ matches: isWide }));

beforeEach(() => {
  table = GROUPS;
  vi.stubGlobal('localStorage', memoryStorage());
  stubWidth(true);
  getSpecies.mockReset().mockResolvedValue({ kingdom: 'Animalia', class: 'Aves' });
  recordsView.mockReset().mockResolvedValue(null);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('openingsFor', () => {
  const idsFor = (...choice: Parameters<typeof openingsFor>) => openingsFor(...choice).map((opening) => opening.id);

  it('starts with where you are, and offers Richness only for groups', () => {
    expect(idsFor('SPECIES', 'explore')).toEqual(['explore', 'series', 'tree', 'about']);
    expect(idsFor('CLASS', 'series')).toEqual(['series', 'explore', 'richness', 'tree', 'about']);
  });

  it('lists Near me and Areas only from within', () => {
    expect(idsFor('SPECIES', 'near')).toEqual(['near', 'explore', 'series', 'tree', 'about']);
    expect(idsFor('SPECIES', 'areas')[0]).toBe('areas');
  });

  it('falls back to Explore where Richness can’t show the taxon', () => {
    expect(idsFor('SPECIES', 'richness')[0]).toBe('explore');
    expect(idsFor('CLASS', 'richness')[0]).toBe('richness');
    expect(idsFor('CLASS', 'richness', false)).toEqual(['explore', 'richness', 'series', 'tree', 'about']);
  });
});

describe('richnessGroupOf', () => {
  const groupOf = async (hit: NameHit) => (await import('~/lib/richness/groupOfTaxon')).richnessGroupOf(hit);

  it('finds a group by its name and kingdom, whatever its rank there', async () => {
    expect(await groupOf(BIRDS)).toBe('Aves.class.Animalia');
    expect(await groupOf({ ...BIRDS, rank: 'ORDER' })).toBe('Aves.class.Animalia');
    expect(await groupOf({ ...BIRDS, scientificName: 'Animalia', rank: 'KINGDOM' })).toBe('Animalia.kingdom.Life');
  });

  it('has none for a species or a name no map holds, without asking GBIF', async () => {
    expect(await groupOf(ROBIN)).toBeNull();
    expect(await groupOf({ ...BIRDS, scientificName: 'Dodo' })).toBeNull();
    expect(getSpecies).not.toHaveBeenCalled();
  });

  it('tells namesakes apart by their classification', async () => {
    // A second Parus, straight under the animals, and none among plants.
    table = {
      ...GROUPS,
      names: [...GROUPS.names, 'Parus'],
      rankOf: [...GROUPS.rankOf, 6],
      parents: [...GROUPS.parents, 1],
    };
    const parus: NameHit = { ...BIRDS, scientificName: 'Parus', rank: 'GENUS' };
    getSpecies.mockResolvedValue({ kingdom: 'Animalia', class: 'Aves', family: 'Paridae' });
    expect(await groupOf(parus)).toBe('Parus.genus.Paridae');
    getSpecies.mockResolvedValue({ kingdom: 'Plantae' });
    expect(await groupOf(parus)).toBeNull();
  });
});

describe('showTaxonOnMap', () => {
  async function loadStores(search = '') {
    await openAddress(`/${search}`);
    return {
      ...(await import('~/stores/open-taxon')),
      ...(await import('~/stores/analyse')),
      ...(await import('~/stores/explorer')),
      ...(await import('~/stores/destination')),
      ...(await import('~/stores/mode')),
      ...(await import('~/stores/richness')),
    };
  }

  it('filters Explore from any mode, and goes to the taxon’s records', async () => {
    const stores = await loadStores('?analyse=1&ak=5');
    stores.showTaxonOnMap(ROBIN, { destination: 'explore', isOnMap: true });
    expect(stores.$mapDestination.get()).toBe('explore');
    expect(stores.$taxonKeys.get()).toEqual([ROBIN.key]);
    expect(recordsView).toHaveBeenCalledWith(expect.objectContaining({ taxonKeys: [ROBIN.key] }));
  });

  it('leaves the flight to the link from another page', async () => {
    const stores = await loadStores();
    stores.showTaxonOnMap(ROBIN, { destination: 'explore', isOnMap: false });
    expect(stores.$taxonKeys.get()).toEqual([ROBIN.key]);
    expect(recordsView).not.toHaveBeenCalled();
  });

  it.each([
    [true, 'results'],
    [false, 'none'],
  ])('puts an open About away (side panel: %s)', async (isWide, panel) => {
    stubWidth(isWide);
    const stores = await loadStores('?panel=about&taxon=212');
    stores.showTaxonOnMap(ROBIN, { destination: 'explore', isOnMap: true });
    expect(stores.$panel.get()).toBe(panel);
  });

  it('shows a taxon in Time series, letting go of the last one’s cell', async () => {
    const stores = await loadStores('?analyse=1&atab=richness');
    stores.$analyseCellPinned.set(true);
    stores.$analysePanelOpen.set(false);
    stores.showTaxonOnMap(ROBIN, { destination: 'series', isOnMap: true });
    expect(stores.$mapDestination.get()).toBe('series');
    expect(stores.$analyseTaxon.get()).toBe(ROBIN.key);
    expect(stores.$analyseCellPinned.get()).toBe(false);
    expect(stores.$analysePanelOpen.get()).toBe(true);
    expect(stores.$taxonKeys.get()).toEqual([]);
  });

  it('maps a group in Richness, or all life without one', async () => {
    const stores = await loadStores();
    const richnessGroup = 'Aves.class.Animalia';
    stores.showTaxonOnMap(BIRDS, { destination: 'richness', richnessGroup, isOnMap: true });
    expect(stores.$mapDestination.get()).toBe('richness');
    expect(stores.$richnessGroup.get()).toBe(richnessGroup);
    stores.showTaxonOnMap(BIRDS, { destination: 'richness', isOnMap: true });
    expect(stores.$richnessGroup.get()).toBeNull();
  });

  it('filters Near me in place', async () => {
    const stores = await loadStores('?near=1&at=51.5,-0.1');
    stores.showTaxonOnMap(ROBIN, { destination: 'near', isOnMap: true });
    expect(stores.$mapDestination.get()).toBe('near');
    expect(stores.$taxonKeys.get()).toEqual([ROBIN.key]);
    expect(recordsView).not.toHaveBeenCalled();
  });
});

describe('useTaxonOpenings', () => {
  const DELAY_MS = 300;

  async function setUp(search: string, page: 'map' | 'tree' | 'about' = 'map', first: NameHit | null = BIRDS) {
    await openAddress(`/${search}`);
    const { useTaxonOpenings } = await import('~/composables/useTaxonOpenings');
    const hit = ref<NameHit | null>(first);
    const scope = effectScope();
    const openings = scope.run(() => useTaxonOpenings(hit, page))!;
    return { hit, scope, ...openings };
  }

  it('starts with the open mode, About when that is open, or the page', async () => {
    expect((await setUp('?analyse=1')).mainOpening(ROBIN)).toBe('series');
    expect((await setUp('?panel=about&taxon=212')).mainOpening(ROBIN)).toBe('about');
    expect((await setUp('', 'tree')).mainOpening(ROBIN)).toBe('tree');
    expect((await setUp('', 'map', null)).openings.value).toEqual([]);
  });

  it('says when Richness has no map of a group, and forgets it for the next', async () => {
    vi.useFakeTimers();
    const { hit, hasNoRichness, openings } = await setUp('?analyse=1&atab=richness');
    await vi.advanceTimersByTimeAsync(DELAY_MS);
    expect(hasNoRichness.value).toBe(false);
    hit.value = { ...BIRDS, key: 7, scientificName: 'Dodo' };
    await nextTick();
    expect(openings.value[0]!.id).toBe('richness');
    await vi.advanceTimersByTimeAsync(DELAY_MS);
    expect(hasNoRichness.value).toBe(true);
    expect(openings.value[0]!.id).toBe('explore');
    hit.value = ROBIN;
    await nextTick();
    expect(hasNoRichness.value).toBe(false);
  });

  it('counts a failed lookup as no map, but not one it gave up on', async () => {
    vi.useFakeTimers();
    getSpecies.mockRejectedValue(new Error('offline'));
    const failed = await setUp('');
    await vi.advanceTimersByTimeAsync(DELAY_MS);
    expect(failed.hasNoRichness.value).toBe(true);

    let fail = () => {};
    getSpecies.mockReturnValue(new Promise((_resolve, reject) => (fail = () => reject(new Error('late')))));
    const left = await setUp('');
    await vi.advanceTimersByTimeAsync(DELAY_MS);
    left.scope.stop();
    fail();
    await vi.advanceTimersByTimeAsync(0);
    expect(left.hasNoRichness.value).toBe(false);
  });
});
