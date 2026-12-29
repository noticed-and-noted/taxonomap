// @vitest-environment jsdom
/** GIS mode's layers and panels, what its panel is on, and what its buttons do. */
import type { MapArea, MapItem } from '~/lib/areas/model';
import type { NameHit } from '~/lib/gbif';
import { hexAt } from '~/lib/richness/hexGrid';
import { GROUPS, INDEX } from './helpers/group-maps';
import { openAddress } from './helpers/stores';

const mocks = vi.hoisted(() => ({ loadCatalogue: vi.fn(), saveFile: vi.fn() }));
vi.mock('~/lib/richness/catalogue', async (original) => ({
  ...(await original<typeof import('~/lib/richness/catalogue')>()),
  loadCatalogue: mocks.loadCatalogue,
}));
vi.mock('~/lib/util/saveFile', () => ({ saveFile: mocks.saveFile }));

async function loadStores(search = '?gis=1') {
  await openAddress(`/${search}`);
  return {
    ...(await import('~/stores/drawn')),
    ...(await import('~/stores/gis')),
    ...(await import('~/stores/gis-selection')),
    ...(await import('~/stores/gis-actions')),
    ...(await import('~/stores/mode')),
    ...(await import('~/stores/map-messages')),
    ...(await import('~/stores/map-filter')),
    ...(await import('~/stores/dots')),
  };
}

const SQUARE: MapArea = {
  name: 'Wood',
  shape: {
    kind: 'polygon',
    corners: [
      [0, 50],
      [2, 50],
      [2, 52],
      [0, 52],
    ],
  },
};
const LINE: MapItem = {
  name: 'Walk',
  shape: {
    kind: 'line',
    corners: [
      [0, 50],
      [2, 52],
    ],
  },
};
const VIEW = { box: { west: 0, south: 50, east: 10, north: 55 }, level: 4 } as const;
const HEX = hexAt([1, 51], 5)!;

beforeEach(() => {
  window.matchMedia = vi.fn().mockReturnValue({ matches: false }) as unknown as typeof window.matchMedia;
  mocks.loadCatalogue.mockReset().mockResolvedValue({ index: INDEX, table: GROUPS, names: new Map() });
  mocks.saveFile.mockReset();
});

describe('the layers', () => {
  it('stay with the mode, out of the address elsewhere', async () => {
    const stores = await loadStores();
    stores.showGroup('Paridae.family.Aves');
    expect(stores.$ratedGroup.get()).toBe('Paridae.family.Aves');
    stores.$isTableOpen.set(true);
    stores.setMapMode('explore');
    expect(stores.$isTableOpen.get()).toBe(false);
    expect(stores.$ratedGroup.get()).toBe('Aves.class.Chordata');
    expect(stores.$bakedMapsDrawn.get()).toBe(false);
    stores.setMapMode('gis');
    expect(stores.$ratedGroup.get()).toBe('Paridae.family.Aves');
    expect(stores.$bakedMapsDrawn.get()).toBe(true);
  });

  it('are asked for again when a failed load is retried', async () => {
    const stores = await loadStores();
    stores.retryGisMaps();
    expect(stores.$gisAttempt.get()).toBe(1);
  });
});

describe('the layer of dots', () => {
  it('is read from the address, and kept with the mode', async () => {
    const stores = await loadStores('?gis=1&gd=birds_70');
    expect(stores.$dotSet.get()).toBe('birds');
    expect(stores.$dotInk.get()).toEqual({ isPlain: true, strength: 0.7 });
    stores.setMapMode('explore');
    expect(stores.$dotSet.get()).toBeNull();
    expect(stores.$dotInk.get()).toEqual({ isPlain: false, strength: 1 });
    stores.setMapMode('gis');
    expect(stores.$dotSet.get()).toBe('birds');
  });

  it('takes on the dots Explore was showing, and leaves Explore as it was', async () => {
    const stores = await loadStores('?dots=1&taxon=212');
    expect(stores.$dotSet.get()).toBe('birds');
    stores.setMapMode('gis');
    expect(stores.$dotsLayer.get()).toEqual({ set: 'birds', isOn: true, strength: 90 });
    stores.changeDots({ set: 'all' });
    expect(stores.$dotSet.get()).toBe('all');
    stores.setMapMode('explore');
    expect(stores.$dotSet.get()).toBe('birds');
  });
});

describe('the selection', () => {
  it('is one place, rated by the hexagon around it, until picked again', async () => {
    const stores = await loadStores();
    stores.pickPlace([1, 51, 12]);
    expect(stores.$selection.get()).toEqual({ kind: 'place', point: [1, 51, 12] });
    expect(stores.$countedHexes.get()).toEqual({ level: 6, hexes: [hexAt([1, 51], 6)], isAround: true });
    expect(stores.$selectionFilter.get()).toEqual({ geometry: [expect.stringMatching(/^POLYGON\(\(/)] });
    expect(stores.$dotOutlines.get()).toBeNull();
    expect(stores.placesAt(stores.$selection.get(), 5)).toEqual(new Set([HEX.place]));
    expect(stores.boxOfSelection(stores.$selection.get())).toEqual({ west: 1, south: 51, east: 1, north: 51 });
    stores.pickPlace([1, 51, 12]);
    expect(stores.$selection.get()).toEqual({ kind: 'view' });
    stores.pickPlace([1, 51, 12]);
    stores.pickHex(HEX, false);
    expect(stores.$selection.get().kind).toBe('hexes');
    expect(stores.$dotOutlines.get()).toHaveLength(1);
  });

  it('is everything in view until something is picked', async () => {
    const stores = await loadStores();
    expect(stores.$selection.get()).toEqual({ kind: 'view' });
    expect(stores.$countedHexes.get()).toBeNull();
    expect(stores.$selectionFilter.get()).toBeNull();
    expect(stores.$drawnLevel.get()).toBeNull();
    expect(stores.boxOfSelection(stores.$selection.get())).toBeNull();
    expect(stores.placesAt(stores.$selection.get(), 4)).toBeNull();
    stores.$gisView.set(VIEW);
    expect(stores.$countedHexes.get()).toMatchObject({ level: 4, isAround: false });
    expect(stores.$selectionFilter.get()).toEqual({ geometry: ['POLYGON((0 50,10 50,10 55,0 55,0 50))'] });
    stores.$gisView.set({ level: 2, box: { west: -180, south: -85, east: 180, north: 85 } });
    expect(stores.$selectionFilter.get()).toEqual({});
  });

  it('is an area, its hexagons no more than can be counted', async () => {
    const stores = await loadStores();
    stores.addItems([SQUARE, LINE]);
    stores.selectItem(0);
    const selection = stores.$selection.get();
    expect(selection).toEqual({ kind: 'area', item: SQUARE });
    const { level, hexes } = stores.$countedHexes.get()!;
    expect(stores.$drawnLevel.get()).toBe(level);
    expect(stores.placesAt(selection, level)).toEqual(new Set(hexes.map(({ place }) => place)));
    const geometry = 'POLYGON((0 50,2 50,2 52,0 52,0 50))';
    expect(stores.$selectionFilter.get()).toEqual({ geometry });
    expect(stores.$areaFilters.get()).toEqual([{ geometry }]);
    expect(stores.boxOfSelection(selection)).toEqual({ west: 0, south: 50, east: 2, north: 52 });
  });

  it('is a line, which has no records of its own', async () => {
    const stores = await loadStores();
    stores.addItems([LINE]);
    expect(stores.$selection.get()).toEqual({ kind: 'line', item: LINE });
    expect(stores.$selectionFilter.get()).toBeNull();
    expect(stores.$drawnLevel.get()).toBeNull();
    expect(stores.$countedHexes.get()!.hexes.length).toBeGreaterThan(5);
  });

  it('is the hexagons picked before anything drawn', async () => {
    const stores = await loadStores();
    stores.addItems([SQUARE]);
    stores.pickHex(HEX, false);
    const selection = stores.$selection.get();
    expect(selection).toEqual({ kind: 'hexes', hexes: [HEX] });
    expect(stores.$countedHexes.get()).toEqual({ level: 5, hexes: [HEX], isAround: false });
    expect(stores.$drawnLevel.get()).toBe(5);
    expect(stores.$selectionFilter.get()!.geometry).toEqual([expect.stringMatching(/^POLYGON/)]);
    expect(stores.placesAt(selection, 5)).toEqual(new Set([HEX.place]));
    const { west, east } = stores.boxOfSelection(selection)!;
    expect(west).toBeLessThan(1);
    expect(east).toBeGreaterThan(1);
  });
});

describe('the buttons', () => {
  it('zoom to the selection, or nowhere with none', async () => {
    const stores = await loadStores();
    stores.zoomToSelection();
    expect(stores.$flyTo.get()).toBeNull();
    stores.addItems([SQUARE]);
    stores.zoomToSelection();
    expect(stores.$flyTo.get()).toEqual({ kind: 'bounds', bbox: [0, 50, 2, 52], maxZoom: 12 });
  });

  it('add the view as an area just inside it, saying when it won’t do', async () => {
    const stores = await loadStores();
    stores.addView();
    expect(stores.$drawn.get()).toEqual([]);
    stores.$gisView.set(VIEW);
    stores.addView();
    expect(stores.$drawn.get()[0]!.shape).toMatchObject({ corners: expect.arrayContaining([[0.5, 50.25]]) });
    expect(stores.$gisNotice.get()).toBeNull();
    stores.$gisView.set({ level: 2, box: { west: -180, south: -85, east: 180, north: 85 } });
    stores.addView();
    expect(stores.$gisNotice.get()).toMatch(/too wide/);
  });

  it('save the outlines and read them back from a file', async () => {
    const stores = await loadStores();
    stores.addItems([SQUARE]);
    stores.saveOutlines();
    const [name, text, type] = mocks.saveFile.mock.lastCall as [string, string, string];
    expect([name, type]).toEqual(['taxonomap.geojson', 'application/geo+json']);
    stores.removeItem(0);
    await stores.addFile(new File([text], name));
    expect(stores.$drawn.get()).toEqual([SQUARE]);
    expect(stores.$flyTo.get()).toMatchObject({ bbox: [0, 50, 2, 52] });
    expect(stores.$gisNotice.get()).toBeNull();
  });

  it('say why a file can’t be used', async () => {
    const stores = await loadStores();
    await stores.addFile(new File(['{}'], 'empty.geojson'));
    expect(stores.$gisNotice.get()).toMatch(/^No areas found/);
    const broken = new File([''], 'broken.geojson');
    broken.text = () => Promise.reject(new Error('gone'));
    await stores.addFile(broken);
    expect(stores.$gisNotice.get()).toBe('That file could not be read.');
    const large = new File([''], 'large.geojson');
    Object.defineProperty(large, 'size', { value: 20_000_000 });
    await stores.addFile(large);
    expect(stores.$gisNotice.get()).toMatch(/too large/);
  });
});

describe('a search result', () => {
  const hit = (scientificName: string, rank: string) => ({ scientificName, rank }) as NameHit;

  it('shows a group the maps have', async () => {
    const stores = await loadStores();
    expect(await stores.pickInGis(hit('Paridae', 'FAMILY'))).toBe(true);
    expect(stores.$ratedGroup.get()).toBe('Paridae.family.Aves');
    expect(stores.$mode.get()).toBe('gis');
  });

  it('goes back to Explore for anything else, or without the maps', async () => {
    const stores = await loadStores();
    expect(await stores.pickInGis(hit('Parus major', 'SPECIES'))).toBe(false);
    expect(stores.$mode.get()).toBe('explore');
    // Now that the mode is left, it isn't for GIS to deal with.
    expect(await stores.pickInGis(hit('Paridae', 'FAMILY'))).toBe(false);
    stores.setMapMode('gis');
    mocks.loadCatalogue.mockRejectedValueOnce(new Error('offline'));
    expect(await stores.pickInGis(hit('Paridae', 'FAMILY'))).toBe(false);
    expect(stores.$mode.get()).toBe('explore');
  });
});
