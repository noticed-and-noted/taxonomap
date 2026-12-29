// @vitest-environment jsdom
/** GIS mode's drawing following the stores: opened and closed with the mode, and kept up to date between. */
import type { Map as MlMap } from 'maplibre-gl';
import type { GisLayersOptions } from '~/lib/map/gisStack';
import { hexAt } from '~/lib/richness/hexGrid';
import { $drawn, addItems, clearSelection, pickHex } from '~/stores/drawn';
import {
  $areTownsShown,
  $gisCentre,
  $gisMapStatus,
  $gisMode,
  $gisView,
  $hoveredHex,
  $isCoastShown,
  $isTableOpen,
  $layers,
  $shownLevel,
  $towns,
  changeDots,
  retryGisMaps,
  showGroup,
} from '~/stores/gis';
import { $hdrDraws } from '~/stores/hdr';
import { setHdrLook } from '~/stores/hdr-look';
import { setRamp } from '~/stores/ramp';

const layers = {
  refresh: vi.fn(async () => {}),
  redraw: vi.fn(),
  recolour: vi.fn(),
  dim: vi.fn(),
  outline: vi.fn(),
  coast: vi.fn(),
  level: vi.fn(() => 5),
  stop: vi.fn(),
};
const mocks = vi.hoisted(() => ({ create: vi.fn(), showNames: vi.fn(), easeClear: vi.fn(), isMissing: false }));
vi.mock('~/lib/map/gisLayers', () => {
  if (mocks.isMissing) throw new Error('offline');
  return { createGisLayers: mocks.create };
});
vi.mock('~/lib/map/richnessHexes', () => ({ levelOf: () => 4 }));
vi.mock('~/lib/map/camera', () => ({ easeClear: mocks.easeClear }));
vi.mock('~/lib/map/towns', () => ({
  showNames: mocks.showNames,
  townsOn: () => [{ name: 'Lincoln', place: [-0.5, 53.2] }],
}));

const { drawGis } = await import('~/components/organisms/map/drawGis');

/** A map a tenth of a degree to the pixel, its middle at 0,0. */
function fakeMap() {
  const listeners = new Map<string, () => void>();
  const container = document.createElement('div');
  container.getBoundingClientRect = () => new DOMRect(0, 0, 1000, 800);
  const boxZoom = { enable: vi.fn(), disable: vi.fn() };
  const map = {
    boxZoom,
    getContainer: () => container,
    getCanvas: () => ({ clientWidth: 1000, clientHeight: 800 }),
    getZoom: () => 4,
    isStyleLoaded: () => true,
    unproject: ([across, down]: [number, number]) => {
      const place = { lng: (across - 500) / 10, lat: (400 - down) / 10 };
      return { ...place, wrap: () => place };
    },
    on: (name: string, listener: () => void) => listeners.set(name, listener),
    off: (name: string) => listeners.delete(name),
  };
  return { map: map as unknown as MlMap, listeners, boxZoom };
}

const HEX = hexAt([-0.5, 53.2], 5)!;
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));
const optionsGiven = () => mocks.create.mock.lastCall![1] as GisLayersOptions;

beforeEach(() => {
  vi.clearAllMocks();
  mocks.create.mockReturnValue(layers);
  vi.stubGlobal('requestAnimationFrame', (run: () => void) => run());
  $gisCentre.set(null);
  $gisView.set(null);
  $gisMode.set(false);
  $drawn.set([]);
  clearSelection();
  $isTableOpen.set(false);
});
afterEach(() => vi.unstubAllGlobals());

it('offers to try again when its code couldn’t be loaded', async () => {
  mocks.isMissing = true;
  const { stop } = drawGis(fakeMap().map);
  $gisMode.set(true);
  await vi.waitFor(() => expect($gisMapStatus.get()).toBe('failed'));
  mocks.isMissing = false;
  vi.resetModules();
  retryGisMaps();
  await vi.waitFor(() => expect(mocks.create).toHaveBeenCalled());
  stop();
});

it('draws while the mode is on, telling the panels what is in view', async () => {
  const { map, boxZoom, listeners } = fakeMap();
  const drawing = drawGis(map);
  expect(boxZoom.enable).toHaveBeenCalled();
  expect(drawing.hexAt([0, 51])).toBeUndefined();
  listeners.get('moveend')!();
  listeners.get('idle')!();
  $isTableOpen.set(true);
  expect($gisView.get()).toBeNull();
  expect(mocks.easeClear).not.toHaveBeenCalled();
  $gisMode.set(true);
  expect(boxZoom.disable).toHaveBeenCalled();
  await vi.waitFor(() => expect(layers.refresh).toHaveBeenCalled());
  expect($shownLevel.get()).toBe(5);
  expect($gisView.get()).toEqual({ box: { west: -50, south: -40, east: 50, north: 40 }, level: 4 });
  const { place, kmPerPixel } = $gisCentre.get()!;
  expect(place).toEqual([0, 0]);
  expect(kmPerPixel).toBeCloseTo(40_075 / 8192);
  expect(drawing.hexAt([-0.5, 53.2])).toEqual(HEX);
  $gisMode.set(false);
  expect(layers.stop).toHaveBeenCalledOnce();
  drawing.stop();
});

it('leaves the names hidden when the HDR mode has hidden them', () => {
  const { map, listeners } = fakeMap();
  const { stop } = drawGis(map);
  listeners.get('style.load')!();
  expect(mocks.showNames).toHaveBeenLastCalledWith(map, true);
  setHdrLook({ hasNames: false });
  $hdrDraws.set(true);
  listeners.get('style.load')!();
  expect(mocks.showNames).toHaveBeenLastCalledWith(map, false);
  $hdrDraws.set(false);
  setHdrLook({ hasNames: true });
  stop();
});

it('gives up opening when the mode is left first', async () => {
  const { stop } = drawGis(fakeMap().map);
  $gisMode.set(true);
  $gisMode.set(false);
  await settle();
  expect(mocks.create).not.toHaveBeenCalled();
  stop();
});

describe('while the mode is on', () => {
  async function open() {
    const fake = fakeMap();
    const drawing = drawGis(fake.map);
    $gisMode.set(true);
    await vi.waitFor(() => expect(layers.refresh).toHaveBeenCalled());
    Object.values(layers).forEach((mock) => mock.mockClear());
    return { ...fake, drawing };
  }

  it('gives the layers what the stores hold', async () => {
    const { drawing } = await open();
    const options = optionsGiven();
    expect(options.layers()).toBe($layers.get());
    expect([options.level(), options.lit(5), options.hovered(), options.isCoastShown()]).toEqual([
      null,
      null,
      null,
      true,
    ]);
    expect(options.colours().bare).toBe('#93a79b');
    expect(options.isUnderDots()).toBe(false);
    changeDots({ isOn: true });
    expect(options.isUnderDots()).toBe(true);
    expect(layers.recolour).toHaveBeenCalled();
    changeDots({ isOn: false });
    options.onStatus('ready');
    expect($gisMapStatus.get()).toBe('ready');
    pickHex(HEX, false);
    expect(options.picked()).toEqual([HEX]);
    expect([options.level(), options.lit(5)]).toEqual([5, new Set([HEX.place])]);
    // An area too small to hold a hexagon shows the one it is rated by.
    addItems([{ name: 'Pond', shape: { kind: 'circle', centre: [-0.5, 53.2], radiusKm: 0.1 } }]);
    expect(options.picked()).toEqual([hexAt([-0.5, 53.2], 6)]);
    drawing.stop();
  });

  it('follows the map, the layers, the selection and the colours, until stopped', async () => {
    const { listeners, drawing } = await open();
    listeners.get('moveend')!();
    showGroup(null);
    retryGisMaps();
    expect(layers.refresh).toHaveBeenCalledTimes(3);
    pickHex(HEX, false);
    expect(layers.dim).toHaveBeenCalled();
    layers.outline.mockClear();
    $hoveredHex.set(HEX);
    expect(layers.outline).toHaveBeenCalledOnce();
    $isCoastShown.set(false);
    expect(layers.coast).toHaveBeenCalledOnce();
    setRamp('viridis');
    expect(layers.recolour).toHaveBeenCalledOnce();
    listeners.get('style.load')!();
    expect(layers.redraw).toHaveBeenCalledOnce();
    listeners.get('idle')!();
    expect($towns.get()).toHaveLength(1);
    $areTownsShown.set(false);
    expect(mocks.showNames).toHaveBeenLastCalledWith(expect.anything(), false);
    drawing.stop();
    expect(listeners.size).toBe(0);
    layers.refresh.mockClear();
    showGroup('Paridae.family.Aves');
    expect(layers.refresh).not.toHaveBeenCalled();
  });

  it('keeps the middle in place as the table opens', async () => {
    const { drawing } = await open();
    $isTableOpen.set(true);
    expect(mocks.easeClear).toHaveBeenCalledWith(expect.anything(), [0, 0], [0, 0]);
    expect(layers.refresh).toHaveBeenCalled();
    drawing.stop();
  });
});
