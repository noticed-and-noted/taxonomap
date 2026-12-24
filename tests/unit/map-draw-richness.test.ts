// @vitest-environment jsdom
/** The richness maps following the stores: opened and closed with the tab, and kept up to date between. */
import type { Map as MlMap } from 'maplibre-gl';
import type { RichnessHexesOptions } from '~/lib/map/richnessHexes';
import { $analyseTab } from '~/stores/analyse';
import { $analyseMode } from '~/stores/mode';
import { $hexOpacity } from '~/stores/hex-opacity';
import {
  $richnessColour,
  $richnessGroup,
  $richnessMap,
  $richnessSize,
  pickRichnessHex,
  retryRichness,
} from '~/stores/richness';

const drawing = {
  refresh: vi.fn(),
  redraw: vi.fn(),
  recolour: vi.fn(),
  hexAt: vi.fn(),
  outline: vi.fn(),
  stop: vi.fn(),
};
const CELL = { place: 5, level: 4 } as const;
const mocks = vi.hoisted(() => ({ create: vi.fn(), isMissing: false }));
vi.mock('~/lib/map/richnessHexes', () => {
  if (mocks.isMissing) throw new Error('offline');
  return { createRichnessHexes: mocks.create, richnessHexAt: () => CELL };
});

const { drawRichness } = await import('~/components/organisms/map/drawRichness');

/** A map that only passes events on. */
function fakeMap() {
  const listeners: Record<string, () => void> = {};
  const map = {
    on: (name: string, listener: () => void) => (listeners[name] = listener),
    off: vi.fn(),
  };
  return { map: map as unknown as MlMap, listeners, off: map.off };
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

async function open() {
  $analyseMode.set(true);
  $analyseTab.set('richness');
  await settle();
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.create.mockReturnValue(drawing);
  $analyseTab.set('series');
  $analyseMode.set(false);
  pickRichnessHex(null);
});

it('tries again when its code couldn’t be loaded', async () => {
  mocks.isMissing = true;
  const { stop } = drawRichness(fakeMap().map);
  retryRichness();
  await settle();
  expect(mocks.create).not.toHaveBeenCalled();
  await open();
  await vi.waitFor(() => expect($richnessMap.get().status).toBe('failed'));
  mocks.isMissing = false;
  vi.resetModules();
  retryRichness();
  await vi.waitFor(() => expect(mocks.create).toHaveBeenCalled());
  stop();
});

it('draws while the tab is open, with the picked hexagon outlined', async () => {
  const { map } = fakeMap();
  const richness = drawRichness(map);
  expect(richness.hexAt(0, 0)).toBeUndefined();
  pickRichnessHex([0, 51, 4]);
  await open();
  expect(drawing.refresh).toHaveBeenCalledOnce();
  expect(drawing.outline).toHaveBeenLastCalledWith('picked', CELL);
  pickRichnessHex(null);
  expect(drawing.outline).toHaveBeenLastCalledWith('picked', null);
  richness.outlineHover(CELL);
  expect(drawing.outline).toHaveBeenLastCalledWith('hover', CELL);
  richness.hexAt(1, 2);
  expect(drawing.hexAt).toHaveBeenCalledWith(1, 2);

  $analyseTab.set('series');
  expect(drawing.stop).toHaveBeenCalledOnce();
  richness.outlineHover(CELL);
  expect(drawing.outline).toHaveBeenCalledTimes(3);
  richness.stop();
});

it('gives up opening when the tab closes first', async () => {
  const { stop } = drawRichness(fakeMap().map);
  $analyseMode.set(true);
  $analyseTab.set('richness');
  $analyseTab.set('series');
  await settle();
  expect(mocks.create).not.toHaveBeenCalled();
  stop();
});

it('follows the map, the group and the colours, until stopped', async () => {
  const { map, listeners, off } = fakeMap();
  const richness = drawRichness(map);
  await open();
  drawing.refresh.mockClear();
  listeners['moveend']!();
  $richnessGroup.set('Aves.class.Animalia');
  $richnessSize.set('5');
  retryRichness();
  expect(drawing.refresh).toHaveBeenCalledTimes(4);
  $richnessColour.set('species');
  $hexOpacity.set(0.4);
  expect(drawing.recolour).toHaveBeenCalledTimes(2);
  listeners['style.load']!();
  expect(drawing.redraw).toHaveBeenCalledOnce();

  const options = mocks.create.mock.lastCall![1] as RichnessHexesOptions;
  expect([options.group(), options.colour(), options.opacity()]).toEqual(['Aves.class.Animalia', 'species', 0.4]);
  expect(options.size()).toBe('5');
  expect(options.bareColour()).toBe('#93a79b');
  options.onState({ status: 'empty', level: 3, widthKm: 120 });
  expect($richnessMap.get()).toEqual({ status: 'empty', level: 3, widthKm: 120 });

  richness.stop();
  expect(off).toHaveBeenCalledTimes(2);
  drawing.recolour.mockClear();
  $richnessColour.set('recorded');
  expect(drawing.recolour).not.toHaveBeenCalled();
});
