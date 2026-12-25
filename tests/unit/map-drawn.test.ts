// @vitest-environment jsdom
/** GIS mode's areas and lines on the map: what is drawn, and what clicks, keys, drags and the pointer do. */
import type { Map as MlMap } from 'maplibre-gl';
import type { DrawnShape, MapItem } from '~/lib/areas/model';
import type { LngLat } from '~/lib/gbif/params';
import { openAddress } from './helpers/stores';

const square = (name: string, size: number): MapItem => ({
  name,
  shape: {
    kind: 'polygon',
    corners: [
      [0, 0],
      [size, 0],
      [size, size],
      [0, size],
    ],
  },
});
const LINE: MapItem = {
  name: 'Walk',
  shape: {
    kind: 'line',
    corners: [
      [5, 5],
      [6, 5],
    ],
  },
};

type Listener = (event: { lngLat: { lng: number; lat: number }; preventDefault: () => void }) => void;

/** A flat map, a hundred pixels to the degree. */
function flatMap(centreLng: number) {
  const canvas = document.createElement('canvas');
  document.body.append(canvas);
  canvas.tabIndex = 0;
  const listeners = new Map<string, Listener>();
  const doubleClickZoom = { enable: vi.fn(), disable: vi.fn() };
  const map = {
    getCanvas: () => canvas,
    doubleClickZoom,
    getCenter: () => ({ lng: centreLng, lat: 0 }),
    project: ([lng, lat]: [number, number]) => ({ x: lng * 100, y: lat * 100 }),
    on: (name: string, listener: Listener) => listeners.set(name, listener),
    off: (name: string) => listeners.delete(name),
  } as unknown as MlMap;
  return { map, canvas, doubleClickZoom, listeners };
}

async function setUp(centreLng = 0) {
  await openAddress('/?gis=1');
  const stores = await import('~/stores/drawn');
  const { createDrawnItems, itemAt } = await import('~/lib/map/drawnMap');
  const fake = flatMap(centreLng);
  const show = vi.fn<(data: GeoJSON.FeatureCollection) => void>();
  const onDrawing = vi.fn();
  const drawing = createDrawnItems(fake.map, show, onDrawing);
  const click = (lng: number, lat: number) => drawing.pick({ x: lng * 100, y: lat * 100 }, [lng, lat]);
  const parts = () => drawing.data().features.map((feature) => feature.properties!['part'] as string);
  const send = (name: string, lng: number, lat: number) => {
    const preventDefault = vi.fn();
    fake.listeners.get(name)!({ lngLat: { lng, lat }, preventDefault });
    return preventDefault;
  };
  return { ...fake, stores, show, onDrawing, drawing, click, parts, send, itemAt };
}

/** Stops the test if a shape is not one with corners. */
function cornersIn(shape: DrawnShape): readonly LngLat[] {
  if (shape.kind === 'circle') throw new Error('A circle has no corners');
  return shape.corners;
}

describe('drawing', () => {
  it('makes a polygon, finishing on a click by its first or last corner', async () => {
    const { stores, drawing, click, parts, onDrawing, canvas, doubleClickZoom, show } = await setUp();
    stores.startDraft('polygon');
    expect(onDrawing).toHaveBeenLastCalledWith(true);
    expect(document.activeElement).toBe(canvas);
    expect(doubleClickZoom.disable).toHaveBeenCalled();
    click(0, 0);
    expect(parts()).toEqual([]);
    expect(drawing.move([1, 0])).toBe(true);
    expect(parts()).toEqual(['draft']);
    click(1, 0);
    drawing.move([1, 1]);
    expect(parts()).toEqual(['inside', 'draft']);
    // Too few corners to finish, so a click by the first is another corner.
    click(1, 1);
    click(0.05, 0.05);
    expect(cornersIn(stores.$drawn.get()[0]!.shape)).toEqual([
      [0, 0],
      [1, 0],
      [1, 1],
    ]);
    expect(onDrawing).toHaveBeenLastCalledWith(false);
    expect(doubleClickZoom.enable).toHaveBeenCalled();
    expect(show.mock.lastCall![0].features).toMatchObject([{ properties: { part: 'edge', isSelected: true } }]);
  });

  it('makes a line, finishing on its last place but not its first', async () => {
    const { stores, drawing, click, parts } = await setUp();
    stores.startDraft('line');
    click(0, 0);
    click(1, 0);
    drawing.move([1, 1]);
    expect(parts()).toEqual(['draft']);
    click(1, 1);
    click(0, 0);
    expect(stores.$drawn.get()).toEqual([]);
    click(0, 0);
    expect(cornersIn(stores.$drawn.get()[0]!.shape)).toHaveLength(4);
  });

  it('finishes on a corner over the 180° line, drawn as its copy nearest the middle', async () => {
    const { stores, drawing, click } = await setUp(-179);
    stores.startDraft('polygon');
    click(179, 0);
    click(-179, 0);
    click(-179, 1);
    // The first corner shows at -181, in the copy of the world the map is centred on.
    drawing.pick({ x: -18_100, y: 0 }, [179, 0]);
    expect(cornersIn(stores.$drawn.get()[0]!.shape)).toEqual([
      [179, 0],
      [181, 0],
      [181, 1],
    ]);
  });

  it('takes a click by a corner of a circle as its edge', async () => {
    const { stores, click } = await setUp();
    stores.startDraft('circle');
    click(0, 0);
    click(0.05, 0);
    expect(stores.$drawn.get()[0]!.shape.kind).toBe('circle');
  });
});

it('picks what has its edge under a click, the last drawn first', async () => {
  const { stores, drawing, click, itemAt, map } = await setUp();
  stores.addItems([square('Large', 4), square('Small', 1), LINE]);
  expect(drawing.move([1, 1])).toBe(false);
  expect(click(0.5, 0)).toBe(true);
  expect(stores.$selectedIndex.get()).toBe(1);
  click(4, 2);
  expect(stores.$selectedIndex.get()).toBe(0);
  expect(click(4, 2)).toBe(true);
  // The map has a click inside an area for its hexagon.
  expect(click(2, 2)).toBe(false);
  expect(itemAt(map, stores.$drawn.get(), { x: 550, y: 505 })).toBe(2);
  expect(itemAt(map, stores.$drawn.get(), { x: 620, y: 500 })).toBe(-1);
  const dot: MapItem = {
    name: 'Dot',
    shape: {
      kind: 'line',
      corners: [
        [7, 7],
        [7, 7],
      ],
    },
  };
  expect(itemAt(map, [dot], { x: 700, y: 703 })).toBe(0);
});

describe('keys', () => {
  it('take corners back with Backspace and stop with Escape, leaving others alone', async () => {
    const { stores, drawing, click } = await setUp();
    expect(drawing.key('Escape')).toBe(false);
    stores.startDraft('polygon');
    click(0, 0);
    expect(drawing.key('Enter')).toBe(false);
    expect(drawing.key('Backspace')).toBe(true);
    expect(stores.$draft.get()!.places).toEqual([]);
    expect(drawing.key('Escape')).toBe(true);
    expect(stores.$draft.get()).toBeNull();
  });

  it('put the handles away with Escape', async () => {
    const { stores, drawing } = await setUp();
    stores.addItems([square('Wood', 1)]);
    stores.toggleReshaping();
    expect(drawing.key('Backspace')).toBe(false);
    expect(drawing.key('Escape')).toBe(true);
    expect(stores.$isReshaping.get()).toBe(false);
  });
});

describe('moving a shape', () => {
  it('follows a drag from inside it while it is being reshaped', async () => {
    const { stores, send, click } = await setUp();
    stores.addItems([square('Wood', 1)]);
    expect(send('mousedown', 0.5, 0.5)).not.toHaveBeenCalled();
    stores.toggleReshaping();
    // Nor does a click there pick a hexagon.
    expect(click(0.5, 0.5)).toBe(true);
    expect(send('mousedown', 3, 3)).not.toHaveBeenCalled();
    send('mousemove', 4, 4);
    expect(stores.$draggedShape.get()).toBeNull();
    send('mouseup', 4, 4);

    expect(send('mousedown', 0.5, 0.5)).toHaveBeenCalled();
    send('mousemove', 2.5, 0.5);
    expect(cornersIn(stores.$shownItems.get()[0]!.shape)[0]).toEqual([2, 0]);
    send('mouseup', 2.5, 0.5);
    expect(cornersIn(stores.$drawn.get()[0]!.shape)[0]).toEqual([2, 0]);
    send('mousemove', 9, 9);
    expect(stores.$draggedShape.get()).toBeNull();
  });
});

it('stops listening once destroyed', async () => {
  const { stores, drawing, show, listeners } = await setUp();
  drawing.destroy();
  show.mockClear();
  stores.addItems([square('Late', 1)]);
  expect(show).not.toHaveBeenCalled();
  expect(listeners.size).toBe(0);
});
