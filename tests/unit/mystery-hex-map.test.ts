// @vitest-environment jsdom
/** Mystery Hex's globe, on a stand-in for MapLibre. */
import { createGuessMap } from '~/lib/mystery-hex/guessMap';
import type { Puzzle } from '~/lib/mystery-hex/puzzles';

const { buildStyle } = vi.hoisted(() => ({ buildStyle: vi.fn(async (..._args: unknown[]) => ({ version: 8 })) }));
vi.mock('~/lib/map/style', async (original) => ({ ...(await original<object>()), buildStyle }));
const { prefersReducedMotion } = vi.hoisted(() => ({ prefersReducedMotion: vi.fn(() => false) }));
vi.mock('~/stores/reading', () => ({ mapPixelRatio: () => 1, prefersReducedMotion }));

const PUZZLE: Puzzle = {
  name: 'Somewhere',
  region: 'Earth',
  centre: [10, 20],
  ring: [
    [9, 20],
    [10, 21],
    [11, 20],
    [9, 20],
  ],
  clues: [],
};

const lngLat = (lng: number, lat: number) => ({ lng, lat, wrap: () => ({ lng: lng > 180 ? lng - 360 : lng, lat }) });

class FakeMarker {
  static shown: FakeMarker[] = [];
  place: unknown;
  constructor(readonly options: { element: HTMLElement }) {}
  setLngLat(place: unknown) {
    this.place = place;
    return this;
  }
  addTo() {
    FakeMarker.shown.push(this);
    return this;
  }
  remove() {
    FakeMarker.shown = FakeMarker.shown.filter((marker) => marker !== this);
  }
}

function fakeMapLibre() {
  const canvas = document.createElement('canvas');
  const listeners = new Map<string, (event: unknown) => void>();
  const map = {
    touchZoomRotate: { disableRotation: vi.fn() },
    getCanvas: () => canvas,
    on: (name: string, listener: (event: unknown) => void) => listeners.set(name, listener),
    project: () => ({ x: 50, y: 50 }),
    getCenter: () => lngLat(190, 5),
    getZoom: () => 2,
    zoomTo: vi.fn(),
    flyTo: vi.fn(),
    setStyle: vi.fn(),
    remove: vi.fn(),
  };
  const maplibre = {
    Map: vi.fn(function () {
      return map;
    }),
    Marker: FakeMarker,
  };
  return { map, canvas, listeners, maplibre: maplibre as unknown as typeof import('maplibre-gl') };
}

async function openMap() {
  const fake = fakeMapLibre();
  const onPick = vi.fn();
  const guessMap = await createGuessMap(fake.maplibre, document.createElement('div'), onPick);
  return { ...fake, onPick, guessMap };
}

beforeEach(() => {
  FakeMarker.shown = [];
  buildStyle.mockClear();
});

describe('Mystery Hex’s globe', () => {
  it('picks where it is clicked, but not in the space around it', async () => {
    const { listeners, onPick } = await openMap();
    listeners.get('click')!({ point: { x: 50, y: 50 }, lngLat: lngLat(200, 10) });
    expect(onPick).toHaveBeenCalledExactlyOnceWith([-160, 10]);
    listeners.get('click')!({ point: { x: 90, y: 50 }, lngLat: lngLat(0, 0) });
    expect(onPick).toHaveBeenCalledOnce();
  });

  it('picks its middle with Enter or Space', async () => {
    const { canvas, onPick } = await openMap();
    for (const key of ['Enter', ' ', 'a']) canvas.dispatchEvent(new KeyboardEvent('keydown', { key }));
    expect(onPick.mock.calls).toEqual([[[-170, 5]], [[-170, 5]]]);
  });

  it('shows one pin at a time, and the guesses numbered', async () => {
    const { guessMap } = await openMap();
    guessMap.showPin([1, 2]);
    guessMap.showPin([3, 4]);
    expect(FakeMarker.shown.map(({ place }) => place)).toEqual([[3, 4]]);
    guessMap.showPin(null);
    guessMap.showGuesses([[5, 6]]);
    guessMap.showGuesses([
      [5, 6],
      [7, 8],
    ]);
    expect(FakeMarker.shown.map(({ options }) => options.element.textContent)).toEqual(['1', '2']);
  });

  it('outlines the answer, flying there unless motion is reduced', async () => {
    const { guessMap, map } = await openMap();
    guessMap.showAnswer(PUZZLE);
    await vi.waitFor(() => expect(map.setStyle).toHaveBeenCalled());
    const overlay = buildStyle.mock.lastCall![3] as { selected: GeoJSON.FeatureCollection<GeoJSON.Polygon> };
    expect(overlay.selected.features[0]!.geometry.coordinates).toEqual([PUZZLE.ring]);
    expect(map.flyTo).toHaveBeenLastCalledWith({ center: [10, 20], zoom: 4.5, duration: 2500 });
    prefersReducedMotion.mockReturnValueOnce(true);
    guessMap.showAnswer(PUZZLE);
    expect(map.flyTo).toHaveBeenLastCalledWith(expect.objectContaining({ duration: 0 }));
  });

  it('zooms by steps, follows the theme and goes away', async () => {
    const { guessMap, map } = await openMap();
    guessMap.zoomBy(-1);
    expect(map.zoomTo).toHaveBeenCalledWith(1);
    document.documentElement.dataset['theme'] = 'light';
    await vi.waitFor(() => expect(map.setStyle).toHaveBeenCalledOnce());
    guessMap.destroy();
    expect(map.remove).toHaveBeenCalled();
  });
});
