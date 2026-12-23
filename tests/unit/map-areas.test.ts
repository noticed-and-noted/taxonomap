// @vitest-environment jsdom
/** Areas on the map: what is drawn, and what clicks, keys and the pointer do. */
import type { Map as MlMap } from 'maplibre-gl';
import type { MapArea } from '~/lib/areas/model';
import { openAddress } from './helpers/stores';

const square = (name: string, size: number): MapArea => ({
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

/** A flat map, a hundred pixels to the degree. */
function flatMap(centreLng: number) {
  const canvas = document.createElement('canvas');
  document.body.append(canvas);
  canvas.tabIndex = 0;
  const doubleClickZoom = { enable: vi.fn(), disable: vi.fn() };
  const map = {
    getCanvas: () => canvas,
    doubleClickZoom,
    getCenter: () => ({ lng: centreLng, lat: 0 }),
    project: ([lng, lat]: [number, number]) => ({ x: lng * 100, y: lat * 100 }),
  } as unknown as MlMap;
  return { map, canvas, doubleClickZoom };
}

async function setUp(centreLng = 0) {
  await openAddress('/?areas=1');
  const stores = await import('~/stores/areas');
  const { createAreaDrawing, areaAt, areasGeoJson } = await import('~/lib/map/areaMap');
  const fake = flatMap(centreLng);
  const show = vi.fn<(data: GeoJSON.FeatureCollection) => void>();
  const onDrawing = vi.fn();
  const drawing = createAreaDrawing(fake.map, show, onDrawing);
  const click = (lng: number, lat: number) => drawing.pick({ x: lng * 100, y: lat * 100 }, [lng, lat]);
  const parts = () => drawing.data().features.map((feature) => feature.properties!['part'] as string);
  return { ...fake, stores, show, onDrawing, drawing, click, parts, areaAt, areasGeoJson };
}

it('draws a polygon, finishing on a click by its first or last corner', async () => {
  const { stores, drawing, click, parts, onDrawing, canvas, doubleClickZoom, show } = await setUp();
  stores.startDraft('polygon');
  expect(onDrawing).toHaveBeenLastCalledWith(true);
  expect(document.activeElement).toBe(canvas);
  expect(doubleClickZoom.disable).toHaveBeenCalled();
  click(0, 0);
  expect(parts()).toEqual(['corner']);
  expect(drawing.move([1, 0])).toBe(true);
  expect(parts()).toEqual(['draft', 'corner']);
  click(1, 0);
  // Too few corners to finish, so a click by the first is another corner.
  click(1, 1);
  click(0.05, 0.05);
  expect(stores.$areas.get()).toHaveLength(1);
  expect(stores.$areas.get()[0]!.shape).toMatchObject({
    corners: [
      [0, 0],
      [1, 0],
      [1, 1],
    ],
  });
  expect(onDrawing).toHaveBeenLastCalledWith(false);
  expect(doubleClickZoom.enable).toHaveBeenCalled();
  expect(show.mock.lastCall![0].features).toMatchObject([{ properties: { part: 'area', isSelected: true } }]);
});

it('finishes on a corner over the 180° line, drawn as its copy nearest the middle', async () => {
  const { stores, drawing, click } = await setUp(-179);
  stores.startDraft('polygon');
  click(179, 0);
  click(-179, 0);
  click(-179, 1);
  // The first corner shows at -181, in the copy of the world the map is centred on.
  drawing.pick({ x: -18_100, y: 0 }, [179, 0]);
  expect(stores.$areas.get()[0]!.shape).toMatchObject({
    corners: [
      [179, 0],
      [181, 0],
      [181, 1],
    ],
  });
});

it('takes a click by a corner of a circle as its edge', async () => {
  const { stores, click } = await setUp();
  stores.startDraft('circle');
  click(0, 0);
  click(0.05, 0);
  expect(stores.$areas.get()[0]!.shape.kind).toBe('circle');
});

it('picks the smallest area under a click when nothing is being drawn', async () => {
  const { stores, drawing, click, areaAt } = await setUp();
  stores.addAreas([square('Large', 4), square('Small', 1), square('Medium', 2)]);
  expect(drawing.move([1, 1])).toBe(false);
  click(0.5, 0.5);
  expect(stores.$selectedAreaIndex.get()).toBe(1);
  click(9, 9);
  expect(stores.$selectedAreaIndex.get()).toBe(1);
  expect(areaAt(stores.$areas.get(), [3, 3])).toBe(0);
});

it('takes corners back with Backspace and stops with Escape, leaving other keys alone', async () => {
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

it('stops listening once destroyed', async () => {
  const { stores, drawing, show } = await setUp();
  drawing.destroy();
  show.mockClear();
  stores.addAreas([square('Late', 1)]);
  expect(show).not.toHaveBeenCalled();
});
