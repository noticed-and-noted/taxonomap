// @vitest-environment jsdom
/** The HDR trial following its stores, the theme and the screen. */
import type { Map as MlMap } from 'maplibre-gl';
import type { GlowLook } from '~/lib/map/glowLayer';
import { SPREAD_LAYER } from '~/lib/map/style';
import { setTheme } from '~/lib/theme';
import { $dots, $dotsState } from '~/stores/dots';
import { $canShowHdr, $hdr } from '~/stores/hdr';
import { setRamp } from '~/stores/ramp';

const mocks = vi.hoisted(() => ({ open: vi.fn(), create: vi.fn(), paint: vi.fn(), close: vi.fn() }));
vi.mock('~/lib/map/glowScreen', () => ({ openGlowScreen: mocks.open }));
vi.mock('~/lib/map/glowLayer', () => ({ createGlow: mocks.create }));

// In before the tests, so that drawGlow's own imports of them take no time.
await Promise.all([import('~/lib/map/glowScreen'), import('~/lib/map/glowLayer')]);
const { drawGlow } = await import('~/components/organisms/map/drawGlow');

const TOTALS = { places: 3, records: 9, snapshot: '2026-12-01', share: 0.5, poles: [] };
const settle = () => new Promise((resolve) => setTimeout(resolve, 5));

/** A map that keeps its layers, with the style in unless told. */
function fakeMap(layers = [SPREAD_LAYER]) {
  const listeners: Record<string, () => void> = {};
  const map = {
    on: (name: string, listener: () => void) => (listeners[name] = listener),
    off: vi.fn(),
    getLayer: (id: string) => layers.find((layer) => layer === id),
    addLayer: ({ id }: { id: string }) => void layers.push(id),
    removeLayer: (id: string) => void layers.splice(layers.indexOf(id), 1),
  };
  return { map: map as unknown as MlMap, layers, listeners };
}

/** The screen the window is on, and moving it to another. */
function stubScreen(isHdr: boolean) {
  const query = { matches: isHdr, addEventListener: vi.fn(), removeEventListener: vi.fn() };
  vi.stubGlobal('matchMedia', () => query);
  const move = (matches: boolean) => {
    query.matches = matches;
    (query.addEventListener.mock.lastCall![1] as () => void)();
  };
  return { query, move };
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.open.mockResolvedValue({ close: mocks.close });
  mocks.create.mockReturnValue({ layer: { id: 'dots-glow' }, paint: mocks.paint });
  Object.defineProperty(navigator, 'gpu', { value: {}, configurable: true });
  setTheme('dark');
  $dots.set(true);
  $hdr.set(true);
  $dotsState.set({ status: 'ready', name: 'all', totals: TOTALS });
});

it('glows in the dark theme, on an HDR screen, with the dots on', async () => {
  const { move, query } = stubScreen(true);
  const { map, layers } = fakeMap();
  const stop = drawGlow(map);
  await settle();
  expect(layers).toEqual([SPREAD_LAYER, 'dots-glow']);
  for (const [off, on] of [
    [() => setTheme('light'), () => setTheme('dark')],
    [() => move(false), () => move(true)],
    [() => $dots.set(false), () => $dots.set(true)],
    [() => $hdr.set(false), () => $hdr.set(true)],
  ] as const) {
    off();
    await settle();
    expect(layers).toEqual([SPREAD_LAYER]);
    on();
    await settle();
    expect(layers).toEqual([SPREAD_LAYER, 'dots-glow']);
  }
  stop();
  await settle();
  expect(layers).toEqual([SPREAD_LAYER]);
  expect(query.removeEventListener).toHaveBeenCalledOnce();
  expect(mocks.close).toHaveBeenCalledTimes(5);
});

it('waits for the style, and comes back with a new one', async () => {
  stubScreen(true);
  const { map, layers, listeners } = fakeMap([]);
  const stop = drawGlow(map);
  await settle();
  expect(layers).toEqual([]);
  layers.push(SPREAD_LAYER);
  listeners['style.load']!();
  await settle();
  expect(layers).toEqual([SPREAD_LAYER, 'dots-glow']);
  expect(mocks.open).toHaveBeenCalledOnce();
  stop();
});

it('draws the dots now on the map, once their files are known', async () => {
  stubScreen(true);
  const stop = drawGlow(fakeMap().map);
  await settle();
  const look = mocks.create.mock.lastCall![2] as () => GlowLook | null;
  expect(look()).toMatchObject({ name: 'all', share: 0.5 });
  $dotsState.set({ status: 'loading', name: 'birds', totals: TOTALS });
  expect(look()).toBeNull();
  $dotsState.set({ status: 'loading', name: 'all', totals: null });
  expect(look()).toBeNull();
  stop();
});

it('takes a new ramp’s colours', async () => {
  stubScreen(true);
  const stop = drawGlow(fakeMap().map);
  await settle();
  setRamp('viridis');
  await settle();
  expect(mocks.paint).toHaveBeenCalledOnce();
  setRamp('lichen-fern');
  stop();
});

it('leaves the dots as they are where it can’t open, or fails to', async () => {
  stubScreen(true);
  for (const open of [async () => null, () => Promise.reject(new Error('no graphics card'))]) {
    mocks.open.mockImplementationOnce(open);
    const { map, layers } = fakeMap();
    const stop = drawGlow(map);
    await settle();
    setRamp('viridis');
    setRamp('lichen-fern');
    expect(layers).toEqual([SPREAD_LAYER]);
    stop();
  }
  await settle();
  expect(mocks.close).not.toHaveBeenCalled();
});

it('takes the glow off when the graphics card drops it, or it is turned off while opening', async () => {
  stubScreen(true);
  const { map, layers } = fakeMap();
  const stop = drawGlow(map);
  await settle();
  (mocks.open.mock.lastCall![0] as () => void)();
  await settle();
  expect(layers).toEqual([SPREAD_LAYER]);
  $hdr.set(false);
  $hdr.set(true);
  $hdr.set(false);
  await settle();
  expect(layers).toEqual([SPREAD_LAYER]);
  stop();
});

it('is offered only by a browser with WebGPU', () => {
  Reflect.deleteProperty(navigator, 'gpu');
  stubScreen(true);
  const stop = drawGlow(fakeMap().map);
  expect($canShowHdr.get()).toBe(false);
  stop();
});
