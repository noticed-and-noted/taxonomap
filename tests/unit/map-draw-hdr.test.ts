// @vitest-environment jsdom
/** The HDR mode following its stores, the theme and the screen. */
import type { Map as MlMap } from 'maplibre-gl';
import type { HdrView } from '~/lib/map/hdr/layer';
import { HOVER_LAYER, SPREAD_LAYER } from '~/lib/map/style';
import { setTheme } from '~/lib/theme';
import { $dots } from '~/stores/dot-choice';
import { $dotsState } from '~/stores/dots';
import { $canShowHdr, $hdr, $hdrDraws, $hdrStyle } from '~/stores/hdr';
import { DEFAULT_HDR_LOOK, setHdrLook } from '~/stores/hdr-look';
import { setRamp } from '~/stores/ramp';
import { setReading } from '~/stores/reading';

const mocks = vi.hoisted(() => ({ open: vi.fn(), create: vi.fn(), close: vi.fn() }));
vi.mock('~/lib/map/hdr/screen', () => ({ openHdrScreen: mocks.open }));
vi.mock('~/lib/map/hdr/layer', () => ({ createHdrLayer: mocks.create }));

// In before the tests, so that drawHdr's own imports of them take no time.
await Promise.all([import('~/lib/map/hdr/screen'), import('~/lib/map/hdr/layer')]);
const { drawHdr } = await import('~/components/organisms/map/drawHdr');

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
    moveLayer(id: string, above?: string) {
      removeLayer(id);
      addLayer({ id }, above);
    },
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
  mocks.open.mockResolvedValue({ close: mocks.close });
  mocks.create.mockReturnValue({ id: HDR });
  Object.defineProperty(navigator, 'gpu', { value: {}, configurable: true });
  setTheme('dark');
  $dots.set(true);
  $hdr.set(true);
  setHdrLook(DEFAULT_HDR_LOOK);
  $dotsState.set({ status: 'ready', name: 'all', totals: TOTALS });
});

it('draws the dots in the dark theme, on an HDR screen, with the dots on', async () => {
  const { move, query } = stubScreen(true);
  const { map, layers } = fakeMap();
  const stop = drawHdr(map);
  await settle();
  expect(layers).toEqual(LIT);
  expect($hdrStyle.get()).toEqual({ isNight: true, hasDimNames: true, hasNames: true });
  for (const [off, on] of [
    [() => setTheme('light'), () => setTheme('dark')],
    [() => move(false), () => move(true)],
    [() => $dots.set(false), () => $dots.set(true)],
    [() => $hdr.set(false), () => $hdr.set(true)],
  ] as const) {
    off();
    await settle();
    expect(layers).toEqual(PLAIN);
    expect($hdrDraws.get()).toBe(false);
    expect($hdrStyle.get()).toEqual({ isNight: false, hasDimNames: false, hasNames: true });
    on();
    await settle();
    expect(layers).toEqual(LIT);
  }
  stop();
  await settle();
  expect(layers).toEqual(PLAIN);
  expect(query.removeEventListener).toHaveBeenCalledOnce();
  expect(mocks.close).toHaveBeenCalledTimes(5);
});

it('waits for the style, and comes back with a new one', async () => {
  stubScreen(true);
  const { map, layers, listeners } = fakeMap([]);
  const stop = drawHdr(map);
  await settle();
  expect(layers).toEqual([]);
  layers.push(...PLAIN);
  listeners['style.load']!();
  await settle();
  expect(layers).toEqual(LIT);
  expect(mocks.open).toHaveBeenCalledOnce();
  stop();
});

it('goes over the names with those not kept clear', async () => {
  stubScreen(true);
  const { map, layers } = fakeMap();
  const stop = drawHdr(map);
  await settle();
  setHdrLook({ hasClearNames: false });
  await settle();
  expect(layers).toEqual([SPREAD_LAYER, 'dots', NAME, HDR, HOVER_LAYER]);
  setHdrLook({ hasClearNames: true });
  await settle();
  expect(layers).toEqual(LIT);
  stop();
});

it('asks for no names only while it draws', async () => {
  stubScreen(true);
  setHdrLook({ hasNames: false });
  const stop = drawHdr(fakeMap().map);
  expect($hdrStyle.get().hasNames).toBe(true);
  await settle();
  expect($hdrStyle.get().hasNames).toBe(false);
  stop();
});

it('draws the dots now on the map, once their files are known', async () => {
  stubScreen(true);
  const stop = drawHdr(fakeMap().map);
  await settle();
  expect(viewNow()).toMatchObject({ name: 'all', share: 0.5, space: [0, 0, 0] });
  $dotsState.set({ status: 'loading', name: 'birds', totals: TOTALS });
  expect(viewNow()).toBeNull();
  $dotsState.set({ status: 'loading', name: 'all', totals: null });
  expect(viewNow()).toBeNull();
  stop();
});

it('works the lights out again only for a new ramp or look', async () => {
  stubScreen(true);
  const stop = drawHdr(fakeMap().map);
  await settle();
  setHdrLook({ hasHeat: false });
  const { lights } = viewNow()!;
  expect(viewNow()!.lights).toBe(lights);
  setRamp('viridis');
  expect(viewNow()!.lights).not.toBe(lights);
  setRamp('lichen-fern');
  stop();
});

it('keeps still for viewers who ask for less motion', async () => {
  const { query } = stubScreen(true);
  // The same stand-in answers the system's own setting, which is on.
  const stop = drawHdr(fakeMap().map);
  await settle();
  setHdrLook({ hasTwinkle: true, hasTrails: true });
  expect(viewNow()!.look).toMatchObject({ hasTwinkle: false, hasTrails: false });
  query.matches = false;
  setReading({});
  expect(viewNow()!.look).toMatchObject({ hasTwinkle: true, hasTrails: true });
  stop();
});

it('leaves the dots as they are where it can’t open, or fails to', async () => {
  stubScreen(true);
  for (const open of [async () => null, () => Promise.reject(new Error('no graphics card'))]) {
    mocks.open.mockImplementationOnce(open);
    const { map, layers } = fakeMap();
    const stop = drawHdr(map);
    await settle();
    expect(layers).toEqual(PLAIN);
    expect($hdrDraws.get()).toBe(false);
    stop();
  }
  await settle();
  expect(mocks.close).not.toHaveBeenCalled();
});

it('comes back when the graphics card drops it, but not time after time', async () => {
  stubScreen(true);
  const { map, layers } = fakeMap();
  const stop = drawHdr(map);
  await settle();
  for (const left of [LIT, LIT, PLAIN]) {
    (mocks.open.mock.lastCall![0] as () => void)();
    await settle();
    expect(layers).toEqual(left);
  }
  expect($hdrDraws.get()).toBe(false);
  stop();
});

it('stays off when turned off while opening', async () => {
  stubScreen(true);
  const { map, layers } = fakeMap();
  const stop = drawHdr(map);
  $hdr.set(false);
  $hdr.set(true);
  $hdr.set(false);
  await settle();
  expect(layers).toEqual(PLAIN);
  expect($hdrDraws.get()).toBe(false);
  stop();
});

it('goes on drawing when turned off and on again at once', async () => {
  stubScreen(true);
  const { map, layers } = fakeMap();
  const stop = drawHdr(map);
  await settle();
  $hdr.set(false);
  $hdr.set(true);
  await settle();
  expect(layers).toEqual(LIT);
  expect($hdrDraws.get()).toBe(true);
  stop();
});

it('is offered only by a browser with WebGPU', () => {
  Reflect.deleteProperty(navigator, 'gpu');
  stubScreen(true);
  const stop = drawHdr(fakeMap().map);
  expect($canShowHdr.get()).toBe(false);
  stop();
});
