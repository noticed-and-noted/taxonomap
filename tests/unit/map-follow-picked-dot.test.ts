// @vitest-environment jsdom
/** What goes with the picked dot as the map moves, and the globe turning behind Dots' title screen. */
import type { Map as MlMap } from 'maplibre-gl';
import { followPickedDot } from '~/components/organisms/map/followPickedDot';
import { turnGlobe } from '~/components/organisms/map/turnGlobe';
import { ROUNDED_SQUARE } from '~/lib/map/shareDots';
import { $pickedDotAt, $pickedDotTown, $roundedSquare } from '~/stores/dots';
import { finishDotsIntro } from '~/stores/dots-intro';
import { $selectedHex } from '~/stores/explorer';
import { $dotsMode } from '~/stores/mode';

const mocks = vi.hoisted(() => ({ nearestTown: vi.fn(), isStill: false }));
vi.mock('~/lib/map/nearestTown', () => ({ nearestTown: mocks.nearestTown }));
vi.mock('~/stores/reading', async (original) => ({
  ...(await original<object>()),
  prefersReducedMotion: () => mocks.isStill,
}));

/** A map that keeps its listeners and layers, whose screen is a pixel to a degree. */
function fakeMap(width = 1280) {
  const listeners = new Map<string, Set<() => void>>();
  const layers = new Set<string>();
  const add = (name: string, listener: () => void) =>
    void listeners.set(name, (listeners.get(name) ?? new Set()).add(listener));
  const map = {
    on: add,
    once: add,
    off: (name: string, listener: () => void) => void listeners.get(name)?.delete(listener),
    project: ([across, down]: [number, number]) => ({ x: across, y: down }),
    unproject: vi.fn(([across, down]: [number, number]) => ({ lng: across, lat: down })),
    getLayer: (id: string) => layers.has(id),
    addLayer: vi.fn(({ id }: { id: string }) => void layers.add(id)),
    removeLayer: vi.fn((id: string) => void layers.delete(id)),
    addSource: vi.fn(),
    removeSource: vi.fn(),
    isStyleLoaded: () => true,
    getContainer: () => ({ clientWidth: width, clientHeight: 800 }),
    getCenter: () => ({ lng: 10, lat: 25 }),
    jumpTo: vi.fn(),
    easeTo: vi.fn(),
    setPadding: vi.fn(),
    stop: vi.fn(),
  };
  const emit = (name: string) => [...(listeners.get(name) ?? [])].forEach((listener) => listener());
  return {
    map,
    emit,
    mlMap: map as unknown as MlMap,
    count: () => [...listeners.values()].flatMap((set) => [...set]).length,
  };
}

beforeEach(() => {
  mocks.nearestTown.mockReset().mockReturnValue(null);
  mocks.isStill = false;
  $dotsMode.set(true);
  $selectedHex.set(null);
});

describe('the title screen’s globe', () => {
  it('starts with the style, turns on after each leg, and stops for a hand', () => {
    const { map, emit, mlMap } = fakeMap();
    const stop = turnGlobe(mlMap);
    expect(map.jumpTo).not.toHaveBeenCalled();
    emit('style.load');
    expect(map.jumpTo.mock.calls[0]![0].padding.left).toBeGreaterThan(0);
    expect(map.easeTo).toHaveBeenCalledTimes(1);
    const { easing, center } = map.easeTo.mock.calls[0]![0];
    expect(easing(0.5)).toBe(0.5);
    expect(center[0]).toBeGreaterThan(10);
    emit('moveend');
    expect(map.easeTo).toHaveBeenCalledTimes(2);
    emit('mousedown');
    emit('moveend');
    expect(map.easeTo).toHaveBeenCalledTimes(2);
    stop();
  });

  it('stays still with reduced motion, above the title on a phone', () => {
    mocks.isStill = true;
    const { map, emit, mlMap } = fakeMap(400);
    const stop = turnGlobe(mlMap);
    emit('style.load');
    expect(map.jumpTo.mock.calls[0]![0].padding.bottom).toBeGreaterThan(0);
    expect(map.easeTo).not.toHaveBeenCalled();
    stop();
  });

  it('moves to the middle as the title goes', () => {
    const waiting = fakeMap();
    const stopWaiting = turnGlobe(waiting.mlMap);
    const { map, emit, mlMap } = fakeMap();
    const stop = turnGlobe(mlMap);
    emit('style.load');
    $dotsMode.set(false);
    expect(map.easeTo.mock.lastCall![0].padding.left).toBe(0);
    emit('moveend');
    expect(map.setPadding).toHaveBeenCalledWith({ top: 0, right: 0, bottom: 0, left: 0 });
    $dotsMode.set(true);
    expect(map.jumpTo).toHaveBeenCalledTimes(2);
    mocks.isStill = true;
    finishDotsIntro();
    expect(map.easeTo.mock.lastCall![0].duration).toBe(0);
    // One whose style never came is left alone.
    expect(waiting.map.easeTo).not.toHaveBeenCalled();
    waiting.emit('style.load');
    expect(waiting.map.jumpTo).not.toHaveBeenCalled();
    stop();
    stopWaiting();
  });
});

describe('the picked dot', () => {
  it('is followed over the screen until it goes behind the globe', () => {
    const { map, emit, mlMap, count } = fakeMap();
    const stop = followPickedDot(mlMap);
    $selectedHex.set([-1.5, 52.5, 5]);
    expect($pickedDotAt.get()).toEqual({ x: -1.5, y: 52.5 });
    map.unproject.mockReturnValue({ lng: 120, lat: -10 });
    emit('move');
    expect($pickedDotAt.get()).toBeNull();
    $dotsMode.set(false);
    emit('resize');
    $selectedHex.set([3, 4, 5]);
    expect($pickedDotAt.get()).toBeNull();
    expect($pickedDotTown.get()).toBeNull();
    stop();
    expect(count()).toBe(0);
  });

  it('gets its town once the names around it are in', () => {
    const { emit, mlMap } = fakeMap();
    const stop = followPickedDot(mlMap);
    emit('idle');
    $selectedHex.set([-1.5, 52.5, 5]);
    expect($pickedDotTown.get()).toBeNull();
    mocks.nearestTown.mockReturnValue('Coventry');
    emit('idle');
    expect($pickedDotTown.get()).toBe('Coventry');
    emit('idle');
    expect(mocks.nearestTown).toHaveBeenCalledTimes(2);
    stop();
  });

  it('has its grid square outlined, and drawn again with a new style', () => {
    const { map, emit, mlMap } = fakeMap();
    const stop = followPickedDot(mlMap);
    $roundedSquare.set([
      [0, 0],
      [1, 1],
    ]);
    expect(map.addLayer).toHaveBeenCalledWith(expect.objectContaining({ id: ROUNDED_SQUARE }));
    emit('style.load');
    expect(map.removeSource).toHaveBeenCalledWith(ROUNDED_SQUARE);
    $roundedSquare.set(null);
    expect(map.removeLayer).toHaveBeenCalledTimes(2);
    expect(map.addLayer).toHaveBeenCalledTimes(2);
    stop();
  });
});
