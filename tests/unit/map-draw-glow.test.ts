// @vitest-environment jsdom
/** The dots' light following its stores, the theme and the screen. */
import type { Map as MlMap } from 'maplibre-gl';
import type { HdrView } from '~/lib/map/hdr/layer';
import { HOVER_LAYER, SPREAD_LAYER } from '~/lib/map/style';
import { setTheme } from '~/lib/theme';
import { DEFAULT_DOT_LOOK, setDotLook } from '~/stores/dot-look';
import { $dotsState, $dotTileZoom } from '~/stores/dots';
import { $canShowHdr, $glowDraws } from '~/stores/hdr';
import { $dotsMode } from '~/stores/mode';

const mocks = vi.hoisted(() => ({ open: vi.fn(), create: vi.fn(), close: vi.fn() }));
vi.mock('~/lib/map/hdr/screen', () => ({ openHdrScreen: mocks.open }));
vi.mock('~/lib/map/hdr/layer', () => ({ createHdrLayer: mocks.create }));

// In before the tests, so that drawGlow's own imports of them take no time.
await Promise.all([import('~/lib/map/hdr/screen'), import('~/lib/map/hdr/layer')]);
const { drawGlow } = await import('~/components/organisms/map/drawGlow');

const HDR = 'dots-hdr';
const NAME = 'place_city';
const TOTALS = { places: 3, records: 9, snapshot: '2026-12-01', share: 0.5, poles: [] };
const PLAIN = [SPREAD_LAYER, 'dots', NAME, HOVER_LAYER];
const LIT = [SPREAD_LAYER, 'dots', HDR, NAME, HOVER_LAYER];
const settle = () => new Promise((resolve) => setTimeout(resolve, 5));

/** A map that keeps its layers in order, with the style in unless told. */
function fakeMap(layers = [...PLAIN]) {
  const listeners: Record<string, () => void> = {};
  const removeLayer = (id: string) => void layers.splice(layers.indexOf(id), 1);
  const addLayer = ({ id }: { id: string }, above?: string) => void layers.splice(layers.indexOf(above!), 0, id);
  const map = {
    on: (name: string, listener: () => void) => (listeners[name] = listener),
    off: vi.fn(),
    getLayer: (id: string) => layers.find((layer) => layer === id),
    getLayersOrder: () => [...layers],
    addLayer,
    removeLayer,
    moveLayer: vi.fn((id: string, above?: string) => {
      removeLayer(id);
      addLayer({ id }, above);
    }),
    triggerRepaint: vi.fn(),
  };
  return { map: map as unknown as MlMap, layers, listeners };
}

/** The screen the window is on, and moving it to another. */
function stubScreen(isHdr: boolean) {
  const query = { matches: isHdr, addEventListener: vi.fn(), removeEventListener: vi.fn() };
  vi.stubGlobal('matchMedia', () => query);
  const move = (matches: boolean) => {
    query.matches = matches;
    (query.addEventListener.mock.calls[0]![1] as () => void)();
  };
  return { query, move };
}

const viewNow = () => (mocks.create.mock.lastCall![2] as () => HdrView | null)();

beforeEach(() => {
  vi.clearAllMocks();
  mocks.open.mockResolvedValue({ close: mocks.close, isPastWhite: true });
  mocks.create.mockReturnValue({ id: HDR });
  Object.defineProperty(navigator, 'gpu', { value: {}, configurable: true });
  setTheme('dark');
  $dotsMode.set(true);
  setDotLook(DEFAULT_DOT_LOOK);
  $dotsState.set({ status: 'ready', name: 'all', totals: TOTALS });
});

it('draws the dots’ light in Dots, in the dark theme, on any screen', async () => {
  const { move, query } = stubScreen(true);
  const { map, layers } = fakeMap();
  const stop = drawGlow(map);
  await settle();
  expect(layers).toEqual(LIT);
  expect($canShowHdr.get()).toBe(true);
  move(false);
  await settle();
  expect($canShowHdr.get()).toBe(false);
  expect(layers).toEqual(LIT);
  for (const [off, on] of [
    [() => setTheme('light'), () => setTheme('dark')],
    [() => $dotsMode.set(false), () => $dotsMode.set(true)],
  ] as const) {
    off();
    await settle();
    expect(layers).toEqual(PLAIN);
    expect($glowDraws.get()).toBe(false);
    on();
    await settle();
    expect(layers).toEqual(LIT);
  }
  stop();
  await settle();
  expect(layers).toEqual(PLAIN);
  expect(query.removeEventListener).toHaveBeenCalledOnce();
  expect(mocks.close).toHaveBeenCalledTimes(3);
});

it('waits for the style, and comes back with a new one', async () => {
  stubScreen(true);
  const { map, layers, listeners } = fakeMap([]);
  const stop = drawGlow(map);
  await settle();
  expect(layers).toEqual([]);
  layers.push(...PLAIN);
  listeners['style.load']!();
  await settle();
  expect(layers).toEqual(LIT);
  expect(mocks.open).toHaveBeenCalledOnce();
  stop();
});

it('is moved only when another layer has come between it and the names', async () => {
  stubScreen(true);
  const { map, layers } = fakeMap();
  const stop = drawGlow(map);
  await settle();
  $dotsState.set({ status: 'loading', name: 'all', totals: TOTALS });
  await settle();
  expect(map.moveLayer).not.toHaveBeenCalled();
  layers.splice(0, layers.length, SPREAD_LAYER, HDR, 'dots', NAME, HOVER_LAYER);
  $dotsState.set({ status: 'ready', name: 'all', totals: TOTALS });
  await settle();
  expect(map.moveLayer).toHaveBeenCalledOnce();
  expect(layers).toEqual(LIT);
  stop();
});

it('draws the dots now on the map, once their files are known', async () => {
  stubScreen(true);
  const stop = drawGlow(fakeMap().map);
  await settle();
  expect(viewNow()).toMatchObject({ name: 'all', share: 0.5, space: [0, 0, 0] });
  $dotsState.set({ status: 'loading', name: 'birds', totals: TOTALS });
  expect(viewNow()).toBeNull();
  $dotsState.set({ status: 'loading', name: 'all', totals: null });
  expect(viewNow()).toBeNull();
  stop();
});

it('works the lights out again only for another set or zoom, not a new look', async () => {
  stubScreen(true);
  const stop = drawGlow(fakeMap().map);
  await settle();
  const { lights } = viewNow()!;
  setDotLook({ bloom: 0.5 });
  expect(viewNow()).toMatchObject({ look: { bloom: 0.5 } });
  expect(viewNow()!.lights).toBe(lights);
  $dotTileZoom.set($dotTileZoom.get() + 1);
  expect(viewNow()!.lights).not.toBe(lights);
  stop();
});

it('offers no HDR where the canvas turns out to stop at white', async () => {
  stubScreen(true);
  mocks.open.mockResolvedValue({ close: mocks.close, isPastWhite: false });
  const { map, layers } = fakeMap();
  const stop = drawGlow(map);
  await settle();
  expect(layers).toEqual(LIT);
  expect($canShowHdr.get()).toBe(false);
  stop();
});

it('leaves the dots as they are where it can’t open, or fails to', async () => {
  stubScreen(true);
  for (const open of [async () => null, () => Promise.reject(new Error('no graphics card'))]) {
    mocks.open.mockImplementationOnce(open);
    const { map, layers } = fakeMap();
    const stop = drawGlow(map);
    await settle();
    expect(layers).toEqual(PLAIN);
    expect($glowDraws.get()).toBe(false);
    stop();
  }
  await settle();
  expect(mocks.close).not.toHaveBeenCalled();
});

it('comes back when the graphics card drops it, but not time after time', async () => {
  stubScreen(true);
  const { map, layers } = fakeMap();
  const stop = drawGlow(map);
  await settle();
  for (const left of [LIT, LIT, PLAIN]) {
    (mocks.open.mock.lastCall![0] as () => void)();
    await settle();
    expect(layers).toEqual(left);
  }
  expect($glowDraws.get()).toBe(false);
  stop();
});

it('stays off when turned off while opening', async () => {
  stubScreen(true);
  const { map, layers } = fakeMap();
  const stop = drawGlow(map);
  $dotsMode.set(false);
  $dotsMode.set(true);
  $dotsMode.set(false);
  await settle();
  expect(layers).toEqual(PLAIN);
  expect($glowDraws.get()).toBe(false);
  stop();
});

it('goes on drawing when turned off and on again at once', async () => {
  stubScreen(true);
  const { map, layers } = fakeMap();
  const stop = drawGlow(map);
  await settle();
  $dotsMode.set(false);
  $dotsMode.set(true);
  await settle();
  expect(layers).toEqual(LIT);
  expect($glowDraws.get()).toBe(true);
  stop();
});

it('is offered only by a browser with WebGPU', () => {
  Reflect.deleteProperty(navigator, 'gpu');
  stubScreen(true);
  const stop = drawGlow(fakeMap().map);
  expect($canShowHdr.get()).toBe(false);
  stop();
});

it('opens a new canvas when the graphics card drops it, and leaves the light out while the style is away', async () => {
  stubScreen(true);
  const { map, layers } = fakeMap();
  const stop = drawGlow(map);
  await settle();
  const lose = mocks.open.mock.lastCall![0] as () => void;
  lose();
  await settle();
  expect(mocks.open).toHaveBeenCalledTimes(2);
  expect(layers).toEqual(LIT);
  $dotsState.set({ status: 'ready', name: 'all', totals: { ...TOTALS } });
  await settle();
  expect(layers).toEqual(LIT);
  layers.length = 0;
  $dotsState.set({ status: 'loading', name: 'all', totals: TOTALS });
  await settle();
  expect(layers).toEqual([]);
  stop();
});
