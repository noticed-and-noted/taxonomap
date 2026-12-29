/** The dots' colours by records and zoom, as the map draws them and the legend says them. */
import {
  dotColour,
  dotLabels,
  dotOpacities,
  dotOpacity,
  dotTileSize,
  dotTileZoom,
  globeDotZoom,
} from '~/lib/map/dotScale';
import { zoomDrop } from '~/lib/map/occGrid';
import { rampColors } from '~/lib/ramp';

type Step = [string, unknown, unknown, ...unknown[]];

/** What a dot gets from a `match` on its tile's zoom that holds a `step` over its records. */
function valueOf(expression: unknown, { total, zoom }: { total: number; zoom: number }): unknown {
  const [, , ...branches] = expression as [string, unknown, ...unknown[]];
  const place = branches.findIndex((branch, index) => index % 2 === 0 && branch === zoom);
  const [, , first, ...steps] = (place < 0 ? branches.at(-1) : branches[place + 1]) as Step;
  const passed = steps.findLastIndex((step, index) => index % 2 === 0 && (step as number) <= total);
  return passed < 0 ? first : steps[passed + 1];
}

it('takes tiles one zoom finer than the map, up to the finest', () => {
  expect([-2, 4.3, 10.9, 11, 16].map((zoom) => dotTileZoom(zoom))).toEqual([0, 5, 11, 12, 12]);
});

it('keeps the tiles shown until the map is well past a step', () => {
  expect([4.8, 5.5, 6.2].map((zoom) => dotTileZoom(zoom, 6))).toEqual([6, 6, 6]);
  expect([4.7, 6.3].map((zoom) => dotTileZoom(zoom, 6))).toEqual([5, 7]);
});

it('sizes tiles so that MapLibre picks the zoom wanted, and finer ones past the finest', () => {
  const pickedZoom = (mapZoom: number, tileZoom: number) =>
    Math.floor(mapZoom + Math.log2(512 / dotTileSize(mapZoom, tileZoom)));
  expect([-1.3, 1.9, 2.2].map((mapZoom) => pickedZoom(mapZoom, 2))).toEqual([2, 2, 2]);
  expect([10.8, 11.5, 15.2].map((mapZoom) => pickedZoom(mapZoom, 12))).toEqual([12, 12, 16]);
});

it('goes by a globe’s own zoom up to 50°, and close in at any latitude', () => {
  const screen = { width: 1200, height: 800 };
  expect(globeDotZoom({ ...screen, lat: 50, zoom: 2 })).toBeCloseTo(2);
  expect(globeDotZoom({ ...screen, lat: -80, zoom: 9 })).toBeCloseTo(9, 1);
});

it('goes by the scale nearest the equator when a globe is seen whole from a pole', () => {
  const view = { width: 1200, height: 800, zoom: -1 };
  const lift = zoomDrop(85) - zoomDrop(50);
  expect(globeDotZoom({ ...view, lat: 85 })).toBeCloseTo(-1 + lift);
  expect(globeDotZoom({ ...view, lat: -85 })).toBeCloseTo(-1 + lift);
});

it('labels each colour with its fewest records, which rise as the map zooms out', () => {
  expect(dotLabels(12, 1)).toEqual(['1', '2', '10', '100', '1K', '10K', '100K']);
  expect(dotLabels(8, 1)).toEqual(['1', '2', '10', '50', '100', '500', '2K']);
  expect(dotLabels(0, 1)).toEqual(['1', '200', '2K', '20K', '100K', '500K', '2M']);
  expect(dotLabels(11, 1)).toEqual(dotLabels(9, 1));
});

it('starts a small group’s colours at fewer records, zoomed out only', () => {
  expect(dotLabels(0, 0.6)).toEqual(dotLabels(0, 1));
  expect(dotLabels(0, 0.05)).toEqual(dotLabels(2, 1));
  expect(dotLabels(8, 0.001)).toEqual(dotLabels(9, 1));
  expect(dotLabels(12, 0.001)).toEqual(dotLabels(12, 1));
});

it('colours a dot by the labels of its own tile’s zoom', () => {
  const colours = rampColors();
  expect(valueOf(dotColour(1), { total: 1, zoom: 12 })).toBe(colours[0]);
  expect(valueOf(dotColour(1), { total: 600, zoom: 12 })).toBe(colours[3]);
  expect(valueOf(dotColour(1), { total: 600, zoom: 8 })).toBe(colours[5]);
  expect(valueOf(dotColour(1), { total: 600, zoom: 0 })).toBe(colours[1]);
});

it('fades shared dots with few records, and no exact place', () => {
  expect(valueOf(dotOpacity(1), { total: 1, zoom: 5 })).toBe(dotOpacities(5)[0]);
  expect(valueOf(dotOpacity(1), { total: 200_000, zoom: 5 })).toBe(1);
  expect(valueOf(dotOpacity(1), { total: 1, zoom: 12 })).toBe(1);
  expect(dotOpacities(5)[0]).toBeLessThan(1);
});

it('takes one colour for shared dots when asked, but not for single places, which are all solid', () => {
  const plain = { plain: '#fff', strength: 0.5 };
  expect(valueOf(dotColour(1, plain), { total: 600, zoom: 8 })).toBe('#fff');
  expect(valueOf(dotColour(1, plain), { total: 600, zoom: 12 })).toBe(valueOf(dotColour(1), { total: 600, zoom: 12 }));
  expect(dotOpacity(1, plain)).toEqual(['*', 0.5, dotOpacity(1)]);
});
