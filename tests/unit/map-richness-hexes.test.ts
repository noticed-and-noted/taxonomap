// @vitest-environment jsdom
/** The richness maps' hexagons on the page's map, with a stand-in for the map, the layer and the worker. */
import { latLngToCell } from 'h3-js';
import type { Map as MlMap } from 'maplibre-gl';
import type { GroupListener } from '~/lib/richness/groupClient';
import type { GroupView } from '~/lib/richness/groupHexes';
import { placeOf } from '~/lib/richness/hexPlaces';
import type { RichnessSize } from '~/lib/richness/view';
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

const { createRichnessHexes, RICHNESS_LAYER, RICHNESS_OUTLINE_LAYER, richnessCell } =
  await import('~/lib/map/richnessHexes');

const LONDON = { lng: -0.12, lat: 51.5 };
const CELL = latLngToCell(LONDON.lat, LONDON.lng, 4);
const HEXES = {
  places: Uint32Array.of(placeOf(CELL, 4)),
  shapes: { corners: new Float32Array(), owners: new Uint32Array(), triangles: new Uint32Array() },
  values: Float32Array.of(150, 4, 1000, 0),
  found: Uint32Array.of(120),
};

/** The page's own layers these sit with, or look like. */
const STYLE_LAYERS = ['spread-fill', 'hover-line', 'selected-line'];

function fakeMap(hasStyle = true) {
  const layers = new Set(hasStyle ? STYLE_LAYERS : []);
  const map = {
    getCenter: () => LONDON,
    getZoom: () => 5,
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

function setUp(hasStyle = true, size: RichnessSize = 'auto') {
  const { map, layers, addLayer } = fakeMap(hasStyle);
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
  expect(mocks.ask).toHaveBeenCalledWith(expect.objectContaining({ group: 3, level: 4 }));
  expect(onState).toHaveBeenLastCalledWith({ status: 'loading', level: 4 });

  answer();
  expect(onState).toHaveBeenLastCalledWith({ status: 'ready', level: 4 });
  expect(addLayer).toHaveBeenCalledWith(expect.objectContaining({ id: RICHNESS_LAYER }), 'spread-fill');
  expect(mocks.setLook).toHaveBeenCalledWith(expect.objectContaining({ isByStep: true }));
  expect(richnessCell(LONDON.lng, LONDON.lat, 4)).toBe(CELL);
  expect(hexes.hexAt(LONDON.lng, LONDON.lat)).toEqual({ cell: CELL, level: 4, found: 120, step: 4 });
  expect(hexes.hexAt(100, 0)).toBeUndefined();
});

it('loads and reports the size picked', async () => {
  const { hexes, onState } = setUp(true, '2');
  await hexes.refresh();
  expect(mocks.ask).toHaveBeenCalledWith(expect.objectContaining({ level: 2 }));
  expect(onState).toHaveBeenLastCalledWith({ status: 'loading', level: 2 });
});

it('only recolours when the view needs nothing new', async () => {
  const { hexes, onState, answer } = setUp();
  await hexes.refresh();
  answer();
  mocks.ask.mockReturnValue(false);
  mocks.setLook.mockReset();
  onState.mockReset();
  await hexes.refresh();
  expect(mocks.setLook).toHaveBeenCalledOnce();
  expect(onState).not.toHaveBeenCalled();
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
  hexes.outline('hover', CELL);
  expect(mocks.setOutlines).not.toHaveBeenCalled();
  hexes.outline('hover', null);
  hexes.outline('hover', null);
  expect(mocks.setOutlines).toHaveBeenCalledExactlyOnceWith([picked]);
});

it('says when there is nothing in view, or it can’t be loaded', async () => {
  const { hexes, onState, answer } = setUp();
  mocks.loadCatalogue.mockRejectedValueOnce(new Error('offline'));
  await hexes.refresh();
  expect(onState).toHaveBeenLastCalledWith({ status: 'failed', level: 4 });
  await hexes.refresh();
  answer({ ...HEXES, places: new Uint32Array() });
  expect(onState).toHaveBeenLastCalledWith({ status: 'empty', level: 4 });
  mocks.listener!.onFail();
  expect(onState).toHaveBeenLastCalledWith({ status: 'failed', level: 4 });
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
