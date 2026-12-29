// @vitest-environment jsdom
/** The dots following their stores: when they are drawn, their status, and the dot under a point. */
import type { Map as MlMap } from 'maplibre-gl';
import { $dotsDrawMap, $dotSet, $dotsState, $dotTileZoom, retryDots } from '~/stores/dots';
import { $selectedHex, $taxonKeys } from '~/stores/explorer';
import { $glowDraws } from '~/stores/hdr';
import { $analyseMode, $dotsMode } from '~/stores/mode';

const TOTALS = { places: 3, records: 9, snapshot: '2026-12-01', share: 1, poles: [[0, 88, 5]] };
const mocks = vi.hoisted(() => ({
  load: vi.fn(),
  addDots: vi.fn(),
  removeDots: vi.fn(),
  dotAt: vi.fn(),
  hideDots: vi.fn(),
  ringDot: vi.fn(),
  sizeDotTiles: vi.fn(),
  drawPolarDots: vi.fn(),
  polarDotAt: vi.fn(),
  removePolarDots: vi.fn(),
}));
vi.mock('~/lib/map/dotTiles', () => ({ loadDotSet: mocks.load, EVERY_DOT: 'all', FINEST_DOT_ZOOM: 12 }));
vi.mock('~/lib/map/dotLayer', () => ({ ...mocks, DOT_SOURCE: 'dots', REACH_PX: { fine: 3, coarse: 10 } }));
vi.mock('~/lib/map/polarDots', () => mocks);
vi.mock('~/components/organisms/map/followPickedDot', () => ({ followPickedDot: () => () => {} }));

const { drawDots } = await import('~/components/organisms/map/drawDots');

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
  $dotsMode.set(false);
  $analyseMode.set(false);
  $taxonKeys.set([]);
  $dotsState.set({ status: 'loading', name: 'all', totals: null });
});

it('draws in Dots, every record’s or one quick group’s', () => {
  expect($dotSet.get()).toBeNull();
  $dotsMode.set(true);
  expect($dotSet.get()).toBe('all');
  $taxonKeys.set([212]);
  expect($dotSet.get()).toBe('birds');
  $taxonKeys.set([11418114, 11493978, 11592253]);
  expect($dotSet.get()).toBe('reptiles');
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

  $dotsMode.set(true);
  await settle();
  expect(mocks.addDots).toHaveBeenCalledWith(map, { name: 'all', share: 1, isHidden: false }, expect.any(Function));
  expect(mocks.addDots.mock.calls[0]![2]()).toBe(6);
  getSource.mockReturnValue({});
  listeners['idle']!({});
  expect($dotsState.get()).toEqual({ status: 'ready', name: 'all', totals: TOTALS });
  // The map draws again on a change, and goes idle again after that.
  const onChange = vi.fn();
  const stopListening = $dotsState.listen(onChange);
  listeners['idle']!({});
  expect(onChange).not.toHaveBeenCalled();
  stopListening();
  listeners['sourcedataloading']!({ sourceId: 'near' });
  expect($dotsState.get().status).toBe('ready');
  listeners['sourcedataloading']!({ sourceId: 'dots' });
  expect($dotsState.get().status).toBe('loading');

  listeners['style.load']!({});
  expect(mocks.addDots).toHaveBeenCalledTimes(2);
  expect(mocks.drawPolarDots).toHaveBeenLastCalledWith(map, TOTALS.poles, {
    name: 'all',
    tileZoom: 6,
    share: 1,
    picked: null,
    isHidden: false,
  });
  $dotsMode.set(false);
  expect(mocks.removeDots).toHaveBeenLastCalledWith(map);
  stop();
  expect(off).toHaveBeenCalledTimes(4);
});

it('swaps in a group’s dots once its files are known, unless another was asked for meanwhile', async () => {
  $dotsMode.set(true);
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
    { name: 'birds', share: 0.5, isHidden: false },
    expect.any(Function),
  );
  expect($dotsState.get()).toMatchObject({ status: 'loading', name: 'birds' });
  stop();
});

it('says so for a group the bake has not got, with no other’s dots in its place', async () => {
  $dotsMode.set(true);
  const { stop } = drawDots(fakeMap().map);
  await settle();
  mocks.load.mockResolvedValue(null);
  $taxonKeys.set([212]);
  await settle();
  expect($dotsState.get()).toEqual({ status: 'failed', name: 'birds', totals: null });
  expect(mocks.removeDots).toHaveBeenCalled();
  stop();
});

it('says when the dots can’t be loaded, and tries again', async () => {
  mocks.load.mockRejectedValueOnce(new Error('offline'));
  const { stop } = drawDots(fakeMap().map);
  $dotsMode.set(true);
  await settle();
  expect($dotsState.get().status).toBe('failed');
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
    expect(mocks.dotAt).toHaveBeenLastCalledWith(map, point, matches ? 10 : 3);
    expect(mocks.polarDotAt).toHaveBeenLastCalledWith(map, [], point, matches ? 10 : 3);
  }
  drawing.stop();
  vi.unstubAllGlobals();
});

it('looks further and further from the keyboard’s crosshair', () => {
  const { map } = fakeMap();
  const drawing = drawDots(map);
  const dot = { records: 1, isPlace: true, point: [0, 0, 12] };
  mocks.dotAt.mockImplementation((_map, _point, reach: number) => (reach === 20 ? dot : null));
  expect(drawing.dotNear({ x: 1, y: 2 })).toBe(dot);
  expect(mocks.dotAt.mock.calls.map(([, , reach]) => reach as number)).toEqual([3, 10, 20]);
  mocks.dotAt.mockReset();
  expect(drawing.dotNear({ x: 1, y: 2 })).toBeFalsy();
  drawing.stop();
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

it('keeps a globe’s tiles through a small change of zoom, as panning makes', () => {
  const { map, listeners, getZoom } = fakeMap();
  const drawing = drawDots(map);
  getZoom.mockReturnValue(4.9);
  listeners['move']!({});
  expect($dotTileZoom.get()).toBe(6);
  drawing.stop();
});

it('keeps a globe’s dots as fine from a pole as from the equator', () => {
  const { map, listeners, getZoom, getCenter } = fakeMap();
  const drawing = drawDots(map);
  getZoom.mockReturnValue(-0.9);
  getCenter.mockReturnValue({ lng: 0, lat: 85 });
  listeners['move']!({});
  expect($dotTileZoom.get()).toBe(2);
  expect(mocks.sizeDotTiles).toHaveBeenLastCalledWith(map, 2);
  drawing.stop();
});

it('rings the dot picked, and drops it when the hexagons come back', async () => {
  const { map } = fakeMap();
  $dotsMode.set(true);
  $selectedHex.set([-1.5, 52.5, 12]);
  const drawing = drawDots(map);
  await settle();
  expect(mocks.ringDot).toHaveBeenLastCalledWith(map, [-1.5, 52.5, 12]);
  $dotsMode.set(false);
  expect($selectedHex.get()).toBeNull();
  expect(mocks.ringDot).toHaveBeenLastCalledWith(map, null);
  drawing.stop();
});

it('hides its dots while their light is drawn', async () => {
  const { map } = fakeMap();
  const drawing = drawDots(map);
  $glowDraws.set(true);
  expect(mocks.hideDots).toHaveBeenLastCalledWith(map, 1, true);
  $glowDraws.set(false);
  $dotsMode.set(true);
  await settle();
  $glowDraws.set(true);
  expect(mocks.hideDots).toHaveBeenLastCalledWith(map, 1, true);
  expect(mocks.drawPolarDots.mock.lastCall![2]).toMatchObject({ isHidden: true });
  $glowDraws.set(false);
  expect(mocks.hideDots).toHaveBeenLastCalledWith(map, 1, false);
  drawing.stop();
});
