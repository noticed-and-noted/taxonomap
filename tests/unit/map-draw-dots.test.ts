// @vitest-environment jsdom
/** The dots trial following its stores: when it draws, its status, and its own state. */
import type { Map as MlMap } from 'maplibre-gl';
import { $dots } from '~/stores/dot-choice';
import { $dotsDrawMap, $dotSet, $dotsState, $dotTileZoom, $missingDotSets, retryDots } from '~/stores/dots';
import { $hasPhoto, $selectedHex, $taxonKeys } from '~/stores/explorer';
import { $hdrDraws } from '~/stores/hdr';
import { setMapShape } from '~/stores/map-shape';
import { $gisMode, $layers, changeDots, showGroup } from '~/stores/gis';
import { $analyseMode } from '~/stores/mode';
import { addItems, clearSelection, pickPlace } from '~/stores/drawn';
import { setRamp } from '~/stores/ramp';

const TOTALS = { places: 3, records: 9, snapshot: '2026-12-01', share: 1, poles: [[0, 88, 5]] };
const mocks = vi.hoisted(() => ({
  load: vi.fn(),
  addDots: vi.fn(),
  removeDots: vi.fn(),
  paintDots: vi.fn(),
  dotAt: vi.fn(),
  maskDots: vi.fn(),
  unmaskDots: vi.fn(),
  ringDot: vi.fn(),
  sizeDotTiles: vi.fn(),
  drawPolarDots: vi.fn(),
  polarDotAt: vi.fn(),
  removePolarDots: vi.fn(),
}));
vi.mock('~/lib/map/dotTiles', () => ({ loadDotSet: mocks.load, EVERY_DOT: 'all', FINEST_DOT_ZOOM: 12 }));
vi.mock('~/lib/map/dotLayer', () => ({ ...mocks, DOT_SOURCE: 'dots', REACH_PX: { fine: 3, coarse: 10 } }));
vi.mock('~/lib/map/polarDots', () => mocks);
vi.mock('~/lib/map/dotMask', () => mocks);

const { drawDots } = await import('~/components/organisms/map/drawDots');

const RAMP_INK = { plain: null, strength: 1 };

/** A map that only passes events on. */
function fakeMap() {
  const listeners: Record<string, (event: object) => void> = {};
  const getSource = vi.fn();
  const off = vi.fn();
  const getZoom = vi.fn(() => 5);
  const getCenter = vi.fn(() => ({ lng: 0, lat: 0 }));
  const getContainer = () => ({ clientWidth: 1200, clientHeight: 800 });
  const on = (name: string, listener: () => void) => (listeners[name] = listener);
  const map = { on, off, getSource, getZoom, getCenter, getContainer };
  return { map: map as unknown as MlMap, listeners, getSource, getZoom, getCenter, off };
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

beforeEach(() => {
  vi.clearAllMocks();
  mocks.load.mockResolvedValue(TOTALS);
  $dots.set(false);
  $analyseMode.set(false);
  $gisMode.set(false);
  $taxonKeys.set([]);
  $dotsState.set({ status: 'loading', name: 'all', totals: null });
});

it('draws in Explore, with no filters or one quick group only', () => {
  $dots.set(true);
  expect($dotsDrawMap.get()).toBe(true);
  $taxonKeys.set([2480498]);
  expect($dotsDrawMap.get()).toBe(false);
  $taxonKeys.set([]);
  $taxonKeys.set([212]);
  expect($dotSet.get()).toBe('birds');
  $taxonKeys.set([11418114, 11493978, 11592253]);
  expect($dotSet.get()).toBe('reptiles');
  $taxonKeys.set([212, 359]);
  expect($dotSet.get()).toBeNull();
  $taxonKeys.set([212]);
  $hasPhoto.set(true);
  expect($dotSet.get()).toBeNull();
  $hasPhoto.set(false);
  $taxonKeys.set([]);
  $analyseMode.set(true);
  expect($dotsDrawMap.get()).toBe(false);
});

it('puts the dots on and takes them off, and says when their tiles are in', async () => {
  const { map, listeners, getSource, off } = fakeMap();
  const { stop } = drawDots(map);
  listeners['style.load']!({});
  listeners['idle']!({});
  expect(mocks.addDots).not.toHaveBeenCalled();

  $dots.set(true);
  await settle();
  expect(mocks.addDots).toHaveBeenCalledWith(
    map,
    { name: 'all', share: 1, ink: RAMP_INK, isHidden: false },
    expect.any(Function),
  );
  expect(mocks.addDots.mock.calls[0]![2]()).toBe(6);
  getSource.mockReturnValue({});
  listeners['idle']!({});
  expect($dotsState.get()).toEqual({ status: 'ready', name: 'all', totals: TOTALS });
  listeners['sourcedataloading']!({ sourceId: 'near' });
  expect($dotsState.get().status).toBe('ready');
  listeners['sourcedataloading']!({ sourceId: 'dots' });
  expect($dotsState.get().status).toBe('loading');

  listeners['style.load']!({});
  expect(mocks.addDots).toHaveBeenCalledTimes(2);
  setRamp('viridis');
  expect(mocks.paintDots).toHaveBeenCalledWith(map, { share: 1, ink: RAMP_INK, isHidden: false });
  expect(mocks.drawPolarDots).toHaveBeenLastCalledWith(map, TOTALS.poles, {
    tileZoom: 6,
    share: 1,
    ink: RAMP_INK,
    picked: null,
    isHidden: false,
  });
  $dots.set(false);
  expect(mocks.removeDots).toHaveBeenLastCalledWith(map);
  stop();
  expect(off).toHaveBeenCalledTimes(4);
});

it('swaps in a group’s dots once its files are known, unless another was asked for meanwhile', async () => {
  $dots.set(true);
  const { map } = fakeMap();
  const { stop } = drawDots(map);
  await settle();
  mocks.load.mockRejectedValueOnce(new Error('offline'));
  $taxonKeys.set([359]);
  mocks.load.mockResolvedValue({ ...TOTALS, share: 0.5 });
  $taxonKeys.set([131]);
  $taxonKeys.set([212]);
  await settle();
  expect(mocks.addDots).toHaveBeenCalledTimes(2);
  expect(mocks.addDots).toHaveBeenLastCalledWith(
    map,
    { name: 'birds', share: 0.5, ink: RAMP_INK, isHidden: false },
    expect.any(Function),
  );
  expect($dotsState.get()).toMatchObject({ status: 'loading', name: 'birds' });
  stop();
});

it('gives the map back to the hexagons for a group the bake has not got', async () => {
  $dots.set(true);
  const { stop } = drawDots(fakeMap().map);
  await settle();
  mocks.load.mockResolvedValue(null);
  $taxonKeys.set([212]);
  await settle();
  expect($missingDotSets.get()).toEqual(['birds']);
  expect($dotsDrawMap.get()).toBe(false);
  stop();
  $missingDotSets.set([]);
});

it('says when the dots can’t be loaded, and tries again', async () => {
  mocks.load.mockRejectedValueOnce(new Error('offline'));
  const { stop } = drawDots(fakeMap().map);
  $dots.set(true);
  await settle();
  expect($dotsState.get().status).toBe('failed');
  setRamp('cividis');
  expect(mocks.paintDots).toHaveBeenLastCalledWith(expect.anything(), { share: 1, ink: RAMP_INK, isHidden: false });
  retryDots();
  await settle();
  expect(mocks.addDots).toHaveBeenCalledOnce();
  stop();
});

it('looks further from a finger than from a mouse', () => {
  const { map } = fakeMap();
  const drawing = drawDots(map);
  const point = { x: 1, y: 2 };
  for (const matches of [false, true]) {
    vi.stubGlobal('matchMedia', () => ({ matches }));
    drawing.dotAt(point);
    expect(mocks.dotAt).toHaveBeenLastCalledWith(map, point, matches ? 'coarse' : 'fine');
    expect(mocks.polarDotAt).toHaveBeenLastCalledWith(map, [], point, matches ? 10 : 3);
  }
  drawing.stop();
  vi.unstubAllGlobals();
});

it('keeps the zoom of the tiles drawn, for the legend', () => {
  const { map, listeners, getZoom } = fakeMap();
  const drawing = drawDots(map);
  expect($dotTileZoom.get()).toBe(6);
  getZoom.mockReturnValue(8.5);
  listeners['move']!({});
  expect($dotTileZoom.get()).toBe(9);
  drawing.stop();
});

it('keeps a globe’s tiles through a small change of zoom, as panning makes, but not a flat map’s', () => {
  const { map, listeners, getZoom } = fakeMap();
  const drawing = drawDots(map);
  getZoom.mockReturnValue(4.9);
  listeners['move']!({});
  expect($dotTileZoom.get()).toBe(6);
  setMapShape('flat');
  listeners['move']!({});
  expect($dotTileZoom.get()).toBe(5);
  setMapShape('globe');
  drawing.stop();
});

it('keeps a globe’s dots as fine from a pole as from the equator, and goes by a flat map’s zoom', () => {
  const { map, listeners, getZoom, getCenter } = fakeMap();
  const drawing = drawDots(map);
  getZoom.mockReturnValue(-0.9);
  getCenter.mockReturnValue({ lng: 0, lat: 85 });
  listeners['move']!({});
  expect($dotTileZoom.get()).toBe(2);
  expect(mocks.sizeDotTiles).toHaveBeenLastCalledWith(map, 2);
  setMapShape('flat');
  listeners['move']!({});
  expect($dotTileZoom.get()).toBe(0);
  setMapShape('globe');
  drawing.stop();
});

it('rings the dot picked, and drops it when the hexagons come back', async () => {
  const { map } = fakeMap();
  $dots.set(true);
  $selectedHex.set([-1.5, 52.5, 12]);
  const drawing = drawDots(map);
  await settle();
  expect(mocks.ringDot).toHaveBeenLastCalledWith(map, [-1.5, 52.5, 12]);
  $taxonKeys.set([2480498]);
  expect($selectedHex.get()).toBeNull();
  expect(mocks.ringDot).toHaveBeenLastCalledWith(map, null);
  drawing.stop();
});

it('hides its dots while the HDR mode draws them', async () => {
  const { map } = fakeMap();
  const drawing = drawDots(map);
  $hdrDraws.set(true);
  expect(mocks.paintDots.mock.lastCall![1]).toMatchObject({ isHidden: true });
  $hdrDraws.set(false);
  $dots.set(true);
  await settle();
  $hdrDraws.set(true);
  expect(mocks.paintDots.mock.lastCall![1]).toMatchObject({ isHidden: true });
  expect(mocks.drawPolarDots.mock.lastCall![2]).toMatchObject({ isHidden: true });
  $hdrDraws.set(false);
  expect(mocks.paintDots.mock.lastCall![1]).toMatchObject({ isHidden: false });
  drawing.stop();
});

describe('in GIS mode', () => {
  beforeEach(() => {
    $gisMode.set(true);
    changeDots({ set: 'birds', isOn: true, strength: 50 });
  });
  afterEach(() => {
    clearSelection();
    changeDots({ isOn: false });
  });

  it('draws the layer’s set, in one colour while hexagons are under it', async () => {
    const { map } = fakeMap();
    const drawing = drawDots(map);
    await settle();
    expect(mocks.addDots.mock.lastCall![1]).toMatchObject({
      name: 'birds',
      ink: { plain: expect.any(String), strength: 0.5 },
    });
    $layers.set($layers.get().map((layer) => ({ ...layer, isOn: false })));
    expect(mocks.paintDots.mock.lastCall![1]).toMatchObject({ ink: { plain: null, strength: 0.5 } });
    showGroup(null);
    changeDots({ isOn: false });
    expect($dotSet.get()).toBeNull();
    expect(mocks.unmaskDots).toHaveBeenLastCalledWith(map);
    drawing.stop();
  });

  it('rings a picked place, and fades what is outside an area', async () => {
    const { map } = fakeMap();
    const drawing = drawDots(map);
    await settle();
    pickPlace([-1.5, 52.5, 12]);
    expect(mocks.ringDot).toHaveBeenLastCalledWith(map, [-1.5, 52.5, 12]);
    addItems([{ name: 'Pond', shape: { kind: 'circle', centre: [-0.5, 53.2], radiusKm: 1 } }]);
    expect(mocks.ringDot).toHaveBeenLastCalledWith(map, null);
    expect(mocks.maskDots.mock.lastCall![1]).toHaveLength(1);
    drawing.stop();
  });
});
