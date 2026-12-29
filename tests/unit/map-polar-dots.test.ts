// @vitest-environment jsdom
/** The dots nearer the poles than tiles go: their colours, the ring, and finding the one under the pointer. */
import type { Map as MlMap } from 'maplibre-gl';
import type { Circle, CircleLayer } from '~/lib/map/circleLayer';
import { DOT_LAYER } from '~/lib/map/dotLayer';
import { dotStyle } from '~/lib/map/dotColours';
import type { PolarDot } from '~/lib/map/dotTiles';
import { parseHexColour } from '~/lib/map/hexColour';
import { drawPolarDots, POLAR_DOTS, polarDotAt, removePolarDots } from '~/lib/map/polarDots';

const setCircles = vi.hoisted(() => vi.fn<(circles: readonly Circle[]) => void>());
vi.mock('~/lib/map/circleLayer', () => ({
  createCircleLayer: (id: string) => ({ id, setCircles }) as unknown as CircleLayer,
}));

const DOTS: PolarDot[] = [
  [0, 86, 1],
  [2, 86, 700],
  [0, -86, 9000],
];
const LOOK = { name: 'all', tileZoom: 2, share: 1, picked: null };

/** A map whose screen is in degrees. */
function fakeMap(layers: string[]) {
  const map = {
    getLayer: (id: string) => (layers.includes(id) ? { id } : undefined),
    getLayersOrder: () => layers,
    addLayer: vi.fn(({ id }: { id: string }) => void layers.push(id)),
    removeLayer: vi.fn(),
    project: ([lng, lat]: [number, number]) => ({ x: lng, y: lat }),
    unproject: ([lng, lat]: [number, number]) => ({ lng, lat }),
  };
  return { map: map as unknown as MlMap, calls: map };
}

beforeEach(() => {
  setCircles.mockClear();
  document.documentElement.style.setProperty('--accent', '#ff0000');
});

it('draws them over the others, in the colours the legend gives', () => {
  const { map, calls } = fakeMap([DOT_LAYER, 'names']);
  drawPolarDots(map, DOTS, LOOK);
  expect(calls.addLayer).toHaveBeenCalledWith(expect.objectContaining({ id: POLAR_DOTS }), 'names');
  const [faint, solid] = setCircles.mock.lastCall![0];
  const { colour, opacity } = dotStyle({ name: 'all', share: 1 }, 2)(700);
  expect(solid).toMatchObject({ lng: 2, lat: 86, colour: parseHexColour(colour), opacity });
  expect(faint!.colour).not.toEqual(solid!.colour);
  drawPolarDots(map, DOTS, LOOK);
  expect(calls.addLayer).toHaveBeenCalledOnce();
});

it('leaves them to their light, but for the ring', () => {
  const { map } = fakeMap([DOT_LAYER, 'names']);
  drawPolarDots(map, DOTS, { ...LOOK, isHidden: true, picked: [2, 86] });
  expect(setCircles.mock.lastCall![0]).toEqual([expect.objectContaining({ lng: 2, lat: 86, hole: 9 })]);
});

it('waits for the other dots', () => {
  const { map, calls } = fakeMap([]);
  drawPolarDots(map, DOTS, LOOK);
  removePolarDots(map);
  expect(polarDotAt(map, DOTS, { x: 0, y: 86 }, 3)).toBeNull();
  expect(calls.addLayer).not.toHaveBeenCalled();
  expect(calls.removeLayer).not.toHaveBeenCalled();
});

it('rings the picked dot when it is one of these', () => {
  const { map } = fakeMap([DOT_LAYER]);
  drawPolarDots(map, DOTS, { ...LOOK, picked: [2, 86, 12] });
  expect(setCircles.mock.lastCall![0].at(-1)).toMatchObject({ lng: 2, lat: 86, hole: 9, colour: [1, 0, 0] });
  drawPolarDots(map, DOTS, { ...LOOK, picked: [2, 50, 12] });
  expect(setCircles.mock.lastCall![0]).toHaveLength(DOTS.length);
});

it('finds the busiest in reach, on the pole in view only', () => {
  const { map, calls } = fakeMap([DOT_LAYER, POLAR_DOTS]);
  expect(polarDotAt(map, DOTS, { x: 1, y: 86 }, 3)).toEqual({ records: 700, isPlace: true, point: [2, 86, 12] });
  expect(polarDotAt(map, DOTS, { x: 0, y: 86 }, 1)?.records).toBe(1);
  expect(polarDotAt(map, DOTS, { x: 90, y: 86 }, 3)).toBeNull();
  expect(polarDotAt(map, DOTS, { x: 0, y: 50 }, 100)).toBeNull();
  removePolarDots(map);
  expect(calls.removeLayer).toHaveBeenCalledWith(POLAR_DOTS);
});

it('reads short and long hex colours', () => {
  expect(parseHexColour('#f00')).toEqual([1, 0, 0]);
  expect(parseHexColour('#0000ff')).toEqual([0, 0, 1]);
});
