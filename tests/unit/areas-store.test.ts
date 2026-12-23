// @vitest-environment jsdom
/** Areas mode's state: drawing, the areas in the address, and coming and going between modes. */
import type { LngLat } from '~/lib/gbif/params';
import { draftHint, type Draft } from '~/lib/areas/draft';
import { openAddress } from './helpers/stores';

async function loadStores(search = '?areas=1') {
  await openAddress(`/${search}`);
  return {
    ...(await import('~/stores/areas')),
    ...(await import('~/stores/area-filter')),
    ...(await import('~/stores/mode')),
    ...(await import('~/stores/map-filter')),
    ...(await import('~/stores/explorer')),
  };
}
type Stores = Awaited<ReturnType<typeof loadStores>>;

const draw = (stores: Stores, ...places: LngLat[]) => places.forEach((place) => stores.addDraftPlace(place));

/** Adds a rectangle a degree across. */
function addSquare(stores: Stores, lng = 0) {
  stores.startDraft('rectangle');
  draw(stores, [lng, 0], [lng + 1, 1]);
}

beforeEach(() => {
  window.matchMedia = vi.fn().mockReturnValue({ matches: false }) as unknown as typeof window.matchMedia;
});

describe('drawing', () => {
  it('finishes a rectangle and a circle on their second place', async () => {
    const stores = await loadStores();
    addSquare(stores);
    stores.startDraft('circle');
    draw(stores, [5, 50], [5.1, 50]);
    expect(stores.$draft.get()).toBeNull();
    expect(stores.$areas.get().map((area) => [area.name, area.shape.kind])).toEqual([
      ['Area A', 'polygon'],
      ['Area B', 'circle'],
    ]);
    expect(stores.$selectedAreaIndex.get()).toBe(1);
  });

  it('finishes a polygon when asked, not before it has three corners', async () => {
    const stores = await loadStores();
    stores.finishDraft();
    stores.startDraft('polygon');
    draw(stores, [0, 0], [1, 0]);
    stores.finishDraft();
    expect(stores.$areas.get()).toEqual([]);
    draw(stores, [9, 9]);
    stores.undoDraft();
    draw(stores, [1, 1]);
    stores.finishDraft();
    expect(stores.$areas.get()[0]!.shape).toEqual({
      kind: 'polygon',
      corners: [
        [0, 0],
        [1, 0],
        [1, 1],
      ],
    });
  });

  it('closes a polygon itself once it has all the corners it can hold', async () => {
    const stores = await loadStores();
    stores.startDraft('polygon');
    const around = (index: number): LngLat => [Math.cos(index / 9.6), Math.sin(index / 9.6)];
    draw(stores, ...Array.from({ length: 60 }, (_unused, index) => around(index)));
    expect(stores.$areas.get()).toHaveLength(1);
  });

  it('keeps a shape that can’t be used in hand, saying why', async () => {
    const stores = await loadStores();
    stores.startDraft('polygon');
    draw(stores, [0, 0], [1, 1], [1, 0], [0, 1]);
    stores.finishDraft();
    expect(stores.$draftProblem.get()).toBe('crosses-itself');
    expect(stores.$draft.get()!.places).toHaveLength(4);
    stores.undoDraft();
    expect(stores.$draftProblem.get()).toBeNull();
    stores.startDraft('circle');
    draw(stores, [0, 0], [0, 0]);
    expect(stores.$draftProblem.get()).toBe('too-small');
    expect(stores.$draft.get()!.places).toHaveLength(1);
  });

  it('carries on over the 180° line on the same turn of the globe', async () => {
    const stores = await loadStores();
    stores.startDraft('rectangle');
    draw(stores, [179, 0], [-179, 1]);
    expect(stores.$areas.get()[0]!.shape).toMatchObject({
      corners: [
        [179, 0],
        [181, 0],
        [181, 1],
        [179, 1],
      ],
    });
  });

  it('ignores places and undo with nothing being drawn, and a sixth area', async () => {
    const stores = await loadStores();
    draw(stores, [0, 0]);
    stores.undoDraft();
    expect(stores.$draft.get()).toBeNull();
    for (let lng = 0; lng < 5; lng++) addSquare(stores, lng * 2);
    stores.startDraft('polygon');
    expect(stores.$draft.get()).toBeNull();
    stores.addAreas(stores.$areas.get().slice(0, 1));
    expect(stores.$areas.get()).toHaveLength(5);
  });

  it('says what to do next', () => {
    const hint = (tool: Draft['tool'], count: number) =>
      draftHint({ tool, places: Array.from({ length: count }, (): LngLat => [0, 0]) }, 'Tap');
    expect([0, 1, 3].map((count) => hint('polygon', count))).toEqual([
      'Tap the first corner',
      'Tap the next corner',
      'Tap the first corner again to finish',
    ]);
    expect([0, 1].map((count) => hint('rectangle', count))).toEqual(['Tap one corner', 'Tap the opposite corner']);
    expect([0, 1].map((count) => hint('circle', count))).toEqual(['Tap the centre', 'Tap a place on the edge']);
  });
});

describe('the areas', () => {
  it('are renamed and removed, the next one taking the place of one gone', async () => {
    const stores = await loadStores();
    [0, 2, 4].forEach((lng) => addSquare(stores, lng));
    stores.selectArea(1);
    stores.renameArea(1, ' Wood ');
    stores.renameArea(1, '  ');
    stores.renameArea(1, 'Wood');
    expect(stores.$areas.get().map((area) => area.name)).toEqual(['Area A', 'Wood', 'Area C']);
    stores.removeArea(1);
    expect(stores.$selectedAreaIndex.get()).toBe(1);
    stores.removeArea(1);
    expect(stores.$selectedAreaIndex.get()).toBe(0);
  });

  it('are what the filter options are counted in, under the filters', async () => {
    const stores = await loadStores('?areas=1&taxon=212');
    expect(stores.$countedFilter.get()).toEqual({ taxonKeys: [212] });
    expect(stores.$selectedAreaFilter.get()).toBeNull();
    addSquare(stores);
    expect(stores.$countedFilter.get()).toEqual({
      taxonKeys: [212],
      geometry: 'POLYGON((0 0,1 0,1 1,0 1,0 0))',
      presentOnly: true,
    });
  });
});

describe('the mode', () => {
  it('gives its areas back on coming back to it, and leaves no trace of them elsewhere', async () => {
    const stores = await loadStores();
    addSquare(stores);
    stores.startDraft('circle');
    stores.setMapMode('explore');
    expect(stores.$mode.get()).toBe('explore');
    expect(stores.$areas.get()).toEqual([]);
    expect(stores.$draft.get()).toBeNull();
    stores.setMapMode('areas');
    expect(stores.$mode.get()).toBe('areas');
    expect(stores.$areas.get()).toHaveLength(1);
  });

  it('gives way to the other modes in a link, its areas with it', async () => {
    const link = 'ag=p_0.0.7ps.0.0.7ps_Wood';
    const alone = await loadStores(`?areas=1&${link}`);
    alone.settleModeLink();
    expect(alone.$areas.get()).toHaveLength(1);
    const stores = await loadStores(`?areas=1&analyse=1&${link}`);
    stores.settleModeLink();
    expect(stores.$mode.get()).toBe('analyse');
    expect(stores.$areas.get()).toEqual([]);
    expect(location.search).toBe('?analyse=1');
  });
});
