// @vitest-environment jsdom
/** The richness maps' hexagons on the page's map, with a stand-in for the map, the layer and the worker. */
import type { Map as MlMap } from 'maplibre-gl';
import type { GroupListener } from '~/lib/richness/groupClient';
import type { GroupView } from '~/lib/richness/groupHexes';
import { hexAt, hexWidthKm, type GridHex } from '~/lib/richness/hexGrid';
import type { RichnessSize } from '~/lib/richness/view';
import { setMapShape } from '~/stores/map-shape';
import { GROUPS, INDEX } from './helpers/group-maps';

const mocks = vi.hoisted(() => ({
  loadCatalogue: vi.fn(),
  ask: vi.fn(),
  stopWorker: vi.fn(),
  setLook: vi.fn(),
  setOutlines: vi.fn(),
  listener: undefined as GroupListener | undefined,
}));
vi.mock('~/lib/richness/catalogue', async (original) => ({
  ...(await original<typeof import('~/lib/richness/catalogue')>()),
  loadCatalogue: mocks.loadCatalogue,
}));
vi.mock('~/lib/richness/groupClient', () => ({
  openGroups: (_worker: unknown, _index: unknown, listener: GroupListener) => {
    mocks.listener = listener;
    return { ask: mocks.ask, stop: mocks.stopWorker };
  },
}));
vi.mock('~/lib/map/hexValueLayer', async (original) => ({
  ...(await original<typeof import('~/lib/map/hexValueLayer')>()),
  createHexValueLayer: (id: string) => ({ id, setValues: vi.fn(), setLook: mocks.setLook }),
}));
vi.mock('~/lib/map/hexOutlineLayer', () => ({
  createHexOutlineLayer: (id: string) => ({ id, setOutlines: mocks.setOutlines }),
}));

const { createRichnessHexes, RICHNESS_LAYER, RICHNESS_OUTLINE_LAYER, richnessHexAt } =
  await import('~/lib/map/richnessHexes');

const LONDON = { lng: -0.12, lat: 51.5 };
const CELL: GridHex = hexAt([LONDON.lng, LONDON.lat], 5)!;
const DRAWN = { level: 5, widthKm: hexWidthKm(5, LONDON.lat) };
const HEXES = {
  places: Uint32Array.of(CELL.place),
  shapes: { corners: new Float32Array(), owners: new Uint32Array(), triangles: new Uint32Array() },
  values: Float32Array.of(150, 4, 1000, 0),
  found: Uint32Array.of(120),
};

/** The page's own layers these sit with, or look like. */
const STYLE_LAYERS = ['spread-fill', 'hover-line', 'selected-line'];

function fakeMap(hasStyle: boolean, zoom: number) {
  const layers = new Set(hasStyle ? STYLE_LAYERS : []);
  const map = {
    getCenter: () => LONDON,
    getZoom: () => zoom,
    getCanvas: () => ({ clientWidth: 1200, clientHeight: 800 }),
    getBounds: () => ({ getWest: () => -1, getSouth: () => 51, getEast: () => 1, getNorth: () => 52 }),
    getLayer: (id: string) => layers.has(id) || undefined,
    getPaintProperty: (id: string, name: string) => {
      if (name === 'line-width') return 2;
      return id === 'hover-line' ? '#ffffff' : '#ff0000';
    },
    addLayer: vi.fn(({ id }: { id: string }) => layers.add(id)),
    removeLayer: vi.fn((id: string) => layers.delete(id)),
  };
  return { map: map as unknown as MlMap, layers, addLayer: map.addLayer };
}

function setUp(hasStyle = true, size: RichnessSize = 'auto', zoom = 5) {
  const { map, layers, addLayer } = fakeMap(hasStyle, zoom);
  const onState = vi.fn();
  const hexes = createRichnessHexes(map, {
    group: () => 'Aves.class.Animalia',
    colour: () => 'recorded',
    size: () => size,
    opacity: () => 0.5,
    bareColour: () => '#ffffff',
    onState,
  });
  const answer = (found: object = HEXES) => {
    const view = mocks.ask.mock.lastCall![0] as GroupView;
    mocks.listener!.onHexes(found as typeof HEXES, view);
  };
  return { hexes, layers, addLayer, onState, answer };
}

beforeEach(() => {
  vi.stubGlobal('Worker', class {});
  mocks.loadCatalogue.mockReset().mockResolvedValue({ index: INDEX, table: GROUPS, names: new Map() });
  mocks.ask.mockReset().mockReturnValue(true);
  mocks.setLook.mockReset();
});
afterEach(() => vi.unstubAllGlobals());

it('loads the group in view, draws it under Spread’s cells and says what is at a place', async () => {
  const { hexes, addLayer, onState, answer } = setUp();
  expect(hexes.hexAt(LONDON.lng, LONDON.lat)).toBeUndefined();
  hexes.recolour();
  await hexes.refresh();
  expect(mocks.ask).toHaveBeenCalledWith(expect.objectContaining({ group: 3, level: 5 }));
  expect(onState).toHaveBeenLastCalledWith({ status: 'loading', ...DRAWN });

  answer();
  expect(onState).toHaveBeenLastCalledWith({ status: 'ready', ...DRAWN });
  expect(addLayer).toHaveBeenCalledWith(expect.objectContaining({ id: RICHNESS_LAYER }), 'spread-fill');
  expect(mocks.setLook).toHaveBeenCalledWith(expect.objectContaining({ measure: 'step' }));
  expect(richnessHexAt(LONDON.lng, LONDON.lat, 5)).toEqual(CELL);
  expect(richnessHexAt(0, 89, 5)).toBeNull();
  expect(hexes.hexAt(LONDON.lng, LONDON.lat)).toEqual({ ...CELL, found: 120, step: 4 });
  expect(hexes.hexAt(100, 0)).toBeUndefined();
  expect(hexes.hexAt(0, 89)).toBeUndefined();
});

it('loads and reports the size picked', async () => {
  const { hexes, onState } = setUp(true, '2');
  await hexes.refresh();
  expect(mocks.ask).toHaveBeenCalledWith(expect.objectContaining({ level: 2 }));
  expect(onState).toHaveBeenLastCalledWith({ status: 'loading', level: 2, widthKm: hexWidthKm(2, LONDON.lat) });
});

it('sizes hexagons by the zoom alone on the flat map', async () => {
  const BETWEEN_LEVELS = 5.5;
  const levelAsked = async () => {
    await setUp(true, 'auto', BETWEEN_LEVELS).hexes.refresh();
    return (mocks.ask.mock.lastCall![0] as GroupView).level;
  };
  expect(await levelAsked()).toBe(6);
  setMapShape('flat');
  expect(await levelAsked()).toBe(5);
  setMapShape('globe');
});

it('only recolours when the view needs nothing new, and says how wide the hexagons now are', async () => {
  const { hexes, onState, answer } = setUp();
  await hexes.refresh();
  answer();
  mocks.ask.mockReturnValue(false);
  mocks.setLook.mockReset();
  onState.mockReset();
  await hexes.refresh();
  expect(mocks.setLook).toHaveBeenCalledOnce();
  expect(onState).toHaveBeenCalledExactlyOnceWith({ status: 'ready', ...DRAWN });
});

it('waits for the map’s style, and draws again after a new one', async () => {
  const { hexes, layers, addLayer, answer } = setUp(false);
  await hexes.refresh();
  answer();
  expect(addLayer).not.toHaveBeenCalled();
  STYLE_LAYERS.forEach((id) => layers.add(id));
  hexes.redraw();
  hexes.redraw();
  expect(addLayer).toHaveBeenCalledTimes(4);
  expect([...layers]).toEqual([...STYLE_LAYERS, RICHNESS_LAYER, RICHNESS_OUTLINE_LAYER]);
});

it('outlines the hexagon under the pointer and the picked one in the colours of the map’s own outlines', async () => {
  const { hexes, answer } = setUp();
  hexes.outline('picked', CELL);
  await hexes.refresh();
  answer();
  const picked = expect.objectContaining({ colour: [1, 0, 0], width: 2 }) as object;
  expect(mocks.setOutlines).toHaveBeenLastCalledWith([picked]);
  hexes.outline('hover', CELL);
  const hovered = expect.objectContaining({ colour: [1, 1, 1] }) as object;
  expect(mocks.setOutlines).toHaveBeenLastCalledWith([hovered, picked]);

  mocks.setOutlines.mockClear();
  hexes.outline('hover', { ...CELL });
  expect(mocks.setOutlines).not.toHaveBeenCalled();
  hexes.outline('hover', null);
  hexes.outline('hover', null);
  expect(mocks.setOutlines).toHaveBeenCalledExactlyOnceWith([picked]);
});

it('says when there is nothing in view, or it can’t be loaded', async () => {
  const { hexes, onState, answer } = setUp();
  mocks.loadCatalogue.mockRejectedValueOnce(new Error('offline'));
  await hexes.refresh();
  expect(onState).toHaveBeenLastCalledWith({ status: 'failed', ...DRAWN });
  await hexes.refresh();
  answer({ ...HEXES, places: new Uint32Array() });
  expect(onState).toHaveBeenLastCalledWith({ status: 'empty', ...DRAWN });
  mocks.listener!.onFail();
  expect(onState).toHaveBeenLastCalledWith({ status: 'failed', ...DRAWN });
});

it('takes the hexagons off the map when stopped, even while loading', async () => {
  const { hexes, layers, answer, onState } = setUp();
  await hexes.refresh();
  answer();
  hexes.stop();
  expect(mocks.stopWorker).toHaveBeenCalled();
  expect([...layers]).toEqual(STYLE_LAYERS);

  const other = setUp();
  mocks.ask.mockClear();
  const loading = other.hexes.refresh();
  other.hexes.stop();
  await loading;
  expect(mocks.ask).not.toHaveBeenCalled();
  mocks.loadCatalogue.mockRejectedValueOnce(new Error('offline'));
  onState.mockReset();
  const failing = setUp();
  const failed = failing.hexes.refresh();
  failing.hexes.stop();
  await failed;
  expect(failing.onState).not.toHaveBeenCalledWith(expect.objectContaining({ status: 'failed' }));
});
