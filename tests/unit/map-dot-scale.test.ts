/** The dots' colours by records and zoom, as the map draws them and the legend says them. */
import { dotColour, dotLabels, dotOpacities, dotOpacity, dotTileZoom } from '~/lib/map/dotScale';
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

it('labels each colour with its fewest records, which rise as the map zooms out', () => {
  expect(dotLabels(12)).toEqual(['1', '2', '10', '100', '1K', '10K', '100K']);
  expect(dotLabels(8)).toEqual(['1', '2', '10', '50', '100', '500', '2K']);
  expect(dotLabels(0)).toEqual(['1', '200', '2K', '20K', '100K', '500K', '2M']);
  expect(dotLabels(11)).toEqual(dotLabels(9));
});

it('colours a dot by the labels of its own tile’s zoom', () => {
  const colours = rampColors();
  expect(valueOf(dotColour(), { total: 1, zoom: 12 })).toBe(colours[0]);
  expect(valueOf(dotColour(), { total: 600, zoom: 12 })).toBe(colours[3]);
  expect(valueOf(dotColour(), { total: 600, zoom: 8 })).toBe(colours[5]);
  expect(valueOf(dotColour(), { total: 600, zoom: 0 })).toBe(colours[1]);
});

it('fades shared dots with few records, and no exact place', () => {
  expect(valueOf(dotOpacity(), { total: 1, zoom: 5 })).toBe(dotOpacities(5)[0]);
  expect(valueOf(dotOpacity(), { total: 200_000, zoom: 5 })).toBe(1);
  expect(valueOf(dotOpacity(), { total: 1, zoom: 12 })).toBe(1);
  expect(dotOpacities(5)[0]).toBeLessThan(1);
});
