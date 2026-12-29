// @vitest-environment jsdom
/** GIS mode's state: drawing, what is drawn in the address, undoing, picking hexagons and reshaping. */
import type { LngLat } from '~/lib/gbif/params';
import { draftHint, type Draft } from '~/lib/areas/draft';
import { hexAt } from '~/lib/richness/hexGrid';
import { openAddress } from './helpers/stores';

async function loadStores(search = '?gis=1') {
  await openAddress(`/${search}`);
  return { ...(await import('~/stores/drawn')), ...(await import('~/stores/mode')) };
}
type Stores = Awaited<ReturnType<typeof loadStores>>;

const draw = (stores: Stores, ...places: LngLat[]) => places.forEach((place) => stores.addDraftPlace(place));

/** Adds a rectangle a degree across. */
function addSquare(stores: Stores, lng = 0) {
  stores.startDraft('rectangle');
  draw(stores, [lng, 0], [lng + 1, 1]);
}

/** Adds a line of two places. */
function addLine(stores: Stores) {
  stores.startDraft('line');
  draw(stores, [0, 0], [1, 1]);
  stores.finishDraft();
}

const namesIn = (stores: Stores) => stores.$drawn.get().map((item) => item.name);

beforeEach(() => {
  window.matchMedia = vi.fn().mockReturnValue({ matches: false }) as unknown as typeof window.matchMedia;
});

describe('drawing', () => {
  it('finishes a rectangle and a circle on their second place, and a line when asked', async () => {
    const stores = await loadStores();
    addSquare(stores);
    stores.startDraft('circle');
    draw(stores, [5, 50], [5.1, 50]);
    expect(stores.$draft.get()).toBeNull();
    addLine(stores);
    expect(stores.$drawn.get().map((item) => [item.name, item.shape.kind])).toEqual([
      ['Area 1', 'polygon'],
      ['Area 2', 'circle'],
      ['Line 1', 'line'],
    ]);
    expect(stores.$selectedItem.get()!.name).toBe('Line 1');
    expect(stores.$areas.get()).toHaveLength(2);
  });

  it('finishes a polygon when asked, not before it has three corners', async () => {
    const stores = await loadStores();
    stores.finishDraft();
    stores.startDraft('polygon');
    draw(stores, [0, 0], [1, 0]);
    stores.finishDraft();
    expect(stores.$drawn.get()).toEqual([]);
    draw(stores, [9, 9]);
    stores.undo();
    draw(stores, [1, 1]);
    stores.finishDraft();
    expect(stores.$drawn.get()[0]!.shape).toEqual({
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
    expect(stores.$drawn.get()).toHaveLength(1);
  });

  it('keeps a shape that can’t be used in hand, saying why', async () => {
    const stores = await loadStores();
    stores.startDraft('polygon');
    draw(stores, [0, 0], [1, 1], [1, 0], [0, 1]);
    stores.finishDraft();
    expect(stores.$shapeProblem.get()).toBe('crosses-itself');
    expect(stores.$draft.get()!.places).toHaveLength(4);
    stores.undo();
    expect(stores.$shapeProblem.get()).toBeNull();
    stores.startDraft('circle');
    draw(stores, [0, 0], [0, 0]);
    expect(stores.$shapeProblem.get()).toBe('too-small');
    expect(stores.$draft.get()!.places).toHaveLength(1);
  });

  it('carries on over the 180° line on the same turn of the globe', async () => {
    const stores = await loadStores();
    stores.startDraft('rectangle');
    draw(stores, [179, 0], [-179, 1]);
    expect(stores.$drawn.get()[0]!.shape).toMatchObject({
      corners: [
        [179, 0],
        [181, 0],
        [181, 1],
        [179, 1],
      ],
    });
  });

  it('ignores places with nothing being drawn, and a sixth area or line', async () => {
    const stores = await loadStores();
    draw(stores, [0, 0]);
    expect(stores.$draft.get()).toBeNull();
    for (let count = 0; count < 5; count++) {
      addSquare(stores, count * 2);
      addLine(stores);
    }
    stores.startDraft('polygon');
    stores.startDraft('line');
    expect(stores.$draft.get()).toBeNull();
    stores.addItems(stores.$drawn.get().slice(0, 1));
    expect(stores.$drawn.get()).toHaveLength(10);
  });

  it('says what to do next', () => {
    const hint = (tool: Draft['tool'], count: number) =>
      draftHint({ tool, places: Array.from({ length: count }, (): LngLat => [0, 0]) }, 'Tap');
    expect([0, 3].map((count) => hint('polygon', count))).toEqual([
      'Tap each corner',
      'Tap the first corner to close it',
    ]);
    expect([0, 1].map((count) => hint('rectangle', count))).toEqual(['Tap one corner', 'Tap the opposite corner']);
    expect([0, 1].map((count) => hint('circle', count))).toEqual(['Tap its centre', 'Tap its edge']);
    expect([0, 1].map((count) => hint('line', count))).toEqual(['Tap where the line starts', 'Tap the next point']);
  });
});

describe('what is drawn', () => {
  it('is renamed and removed, keeping the panel on the one it was on', async () => {
    const stores = await loadStores();
    [0, 2, 4].forEach((lng) => addSquare(stores, lng));
    stores.renameItem(1, ' Wood ');
    stores.renameItem(1, '  ');
    stores.renameItem(1, 'Wood');
    expect(namesIn(stores)).toEqual(['Area 1', 'Wood', 'Area 3']);
    stores.removeItem(0);
    expect(stores.$selectedItem.get()!.name).toBe('Area 3');
    stores.selectItem(0);
    stores.removeItem(1);
    expect(stores.$selectedItem.get()!.name).toBe('Wood');
    stores.removeItem(0);
    expect(stores.$selectedItem.get()).toBeNull();
  });

  it('is removed without selecting anything when nothing was selected', async () => {
    const stores = await loadStores();
    [0, 2].forEach((lng) => addSquare(stores, lng));
    stores.clearSelection();
    stores.removeItem(0);
    expect(stores.$selectedIndex.get()).toBeNull();
  });

  it('goes back a change at a time with Undo', async () => {
    const stores = await loadStores();
    expect(stores.$canUndo.get()).toBe(false);
    stores.undo();
    addSquare(stores);
    addSquare(stores, 2);
    stores.removeItem(0);
    expect(namesIn(stores)).toEqual(['Area 2']);
    expect(stores.$canUndo.get()).toBe(true);
    stores.undo();
    expect(namesIn(stores)).toEqual(['Area 1', 'Area 2']);
    stores.undo();
    stores.undo();
    expect(namesIn(stores)).toEqual([]);
    expect(stores.$canUndo.get()).toBe(false);
  });
});

describe('reshaping', () => {
  it('needs something selected', async () => {
    const stores = await loadStores();
    stores.toggleReshaping();
    expect(stores.$isReshaping.get()).toBe(false);
    stores.dropDraggedShape();
    addSquare(stores);
    stores.toggleReshaping();
    expect(stores.$isReshaping.get()).toBe(true);
    stores.toggleReshaping();
    expect(stores.$isReshaping.get()).toBe(false);
  });

  it('shows a shape as it is dragged, and keeps it once let go of', async () => {
    const stores = await loadStores();
    addSquare(stores);
    addSquare(stores, 2);
    const moved = { kind: 'circle', centre: [9, 9], radiusKm: 5 } as const;
    stores.$draggedShape.set(moved);
    expect(stores.$shownItems.get().map(({ shape }) => shape.kind)).toEqual(['polygon', 'circle']);
    expect(stores.$drawn.get()[1]!.shape.kind).toBe('polygon');
    stores.dropDraggedShape();
    expect(stores.$drawn.get()[1]!.shape).toEqual(moved);
    expect(stores.$draggedShape.get()).toBeNull();
  });

  it('puts a shape back when it won’t do, saying why', async () => {
    const stores = await loadStores();
    addSquare(stores);
    stores.$draggedShape.set({ kind: 'circle', centre: [0, 0], radiusKm: 0 });
    stores.dropDraggedShape();
    expect(stores.$shapeProblem.get()).toBe('too-small');
    expect(stores.$drawn.get()[0]!.shape.kind).toBe('polygon');
  });
});

describe('picking hexagons', () => {
  const [first, second] = [hexAt([0, 51], 4)!, hexAt([9, 51], 4)!];

  it('picks one in place of another, or lets go of it', async () => {
    const stores = await loadStores();
    addSquare(stores);
    stores.pickHex(first, false);
    expect(stores.$selectedItem.get()).toBeNull();
    stores.pickHex(second, false);
    expect(stores.$pickedHexes.get()).toEqual([second]);
    stores.pickHex(second, false);
    expect(stores.$pickedHexes.get()).toEqual([]);
  });

  it('adds to the ones picked, and takes one of them away', async () => {
    const stores = await loadStores();
    stores.pickHex(first, true);
    stores.pickHex(second, true);
    expect(stores.$pickedHexes.get()).toEqual([first, second]);
    stores.pickHex({ ...first }, true);
    expect(stores.$pickedHexes.get()).toEqual([second]);
    stores.pickHex(first, true);
    // One of several picked again without adding is kept alone.
    stores.pickHex(first, false);
    expect(stores.$pickedHexes.get()).toEqual([first]);
  });
});

describe('the mode', () => {
  it('gives its drawing back on coming back to it, and leaves no trace of it elsewhere', async () => {
    const stores = await loadStores();
    addSquare(stores);
    stores.startDraft('circle');
    stores.setMapMode('explore');
    expect(stores.$mode.get()).toBe('explore');
    expect(stores.$drawn.get()).toEqual([]);
    expect(stores.$draft.get()).toBeNull();
    stores.setMapMode('gis');
    expect(stores.$mode.get()).toBe('gis');
    expect(namesIn(stores)).toEqual(['Area 1']);
    expect(stores.$selectedIndex.get()).toBe(0);
  });

  it('gives way to the other modes in a link, its drawing with it', async () => {
    const link = 'ag=p_0.0.7ps.0.0.7ps_Wood';
    const alone = await loadStores(`?gis=1&taxon=212&${link}`);
    alone.settleModeLink();
    expect(alone.$drawn.get()).toHaveLength(1);
    expect(location.search).not.toContain('taxon');
    const stores = await loadStores(`?gis=1&analyse=1&${link}`);
    stores.settleModeLink();
    expect(stores.$mode.get()).toBe('analyse');
    expect(stores.$drawn.get()).toEqual([]);
    expect(location.search).toBe('?analyse=1');
  });
});
