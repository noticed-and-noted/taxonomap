/** The light of the dots by their records. */
import {
  dotLights,
  LIGHT_NUMBERS,
  LIGHTS,
  legendColours,
  peakRecords,
  steadyLight,
  stepColours,
  type LightOptions,
} from '~/lib/map/hdr/lights';

const optionsFor = (name = 'all'): LightOptions => ({ name, tileZoom: 5, share: 1 });

/** The lights as [red, green, blue]. */
function lightsOf(options: LightOptions): number[][] {
  const numbers = dotLights(options);
  return [...Array(LIGHTS).keys()].map((index) => [
    ...numbers.subarray(index * LIGHT_NUMBERS, index * LIGHT_NUMBERS + 3),
  ]);
}

const brightnessOf = (light: number[]) => Math.max(...light);

it('rises from a glimmer to far past white over the full range', () => {
  const brightness = lightsOf(optionsFor()).map(brightnessOf);
  expect(brightness[0]).toBeGreaterThan(0);
  expect(brightness[0]).toBeLessThan(0.05);
  expect(brightness.at(-1)).toBeCloseTo(8);
  brightness.slice(1).forEach((light, index) => expect(light).toBeGreaterThan(brightness[index]!));
});

it('lights a lone record more where each place is a dot apart', () => {
  const [close] = lightsOf({ ...optionsFor(), tileZoom: 12 });
  expect(brightnessOf(close!)).toBeGreaterThan(5 * brightnessOf(lightsOf(optionsFor())[0]!));
});

it('lights few records more at each zoom towards every place, with no sudden step', () => {
  const faintest = [7, 8, 9, 10, 11, 12].map((tileZoom) => brightnessOf(lightsOf({ ...optionsFor(), tileZoom })[0]!));
  expect(faintest[0]).toBe(faintest[1]);
  faintest.slice(2).forEach((light, index) => {
    expect(light).toBeGreaterThan(faintest[index + 1]!);
    expect(light).toBeLessThan(2 * faintest[index + 1]!);
  });
  expect([8, 9, 10, 11, 12].map((tileZoom) => peakRecords(tileZoom, 1))).toEqual([
    50_000, 50_000, 100_000, 200_000, 400_000,
  ]);
});

it('goes from green to white with heat', () => {
  const lights = lightsOf(optionsFor());
  const [red, green, blue] = lights[0]!;
  expect(green).toBeGreaterThan(red!);
  expect(green).toBeGreaterThan(blue!);
  const [hotRed, hotGreen, hotBlue] = lights.at(-1)!;
  expect(hotGreen).toBeCloseTo(hotRed!);
  expect(hotBlue).toBeCloseTo(hotRed!);
});

it('gives a group its own colour', () => {
  const [red, , blue] = lightsOf(optionsFor('birds'))[0]!;
  expect(blue).toBeGreaterThan(red!);
});

it('is brightest at 25 times the last colour’s records', () => {
  expect(peakRecords(5, 1)).toBe(500_000);
});

it('gives the key and the steps colours a style sheet takes, near white at the busiest', () => {
  const colours = legendColours(optionsFor(), 5);
  expect(colours).toHaveLength(5);
  const steps = stepColours(optionsFor());
  expect(steps).toHaveLength(7);
  for (const colour of [...colours, ...steps]) expect(colour).toMatch(/^#[0-9a-f]{6}$/);
  const [red, green, blue] = [1, 3, 5].map((at) => parseInt(colours.at(-1)!.slice(at, at + 2), 16));
  expect(Math.min(red!, green!, blue!)).toBeGreaterThan(230);
});

it('evens out the dots’ growth through a zoom, whenever the step to finer tiles comes', () => {
  const stepAt = (dotZoom: number, tileZoom: number) =>
    steadyLight(dotZoom, tileZoom + 1) / steadyLight(dotZoom, tileZoom);
  expect(steadyLight(4.5, 5)).toBe(1);
  expect(steadyLight(4.9, 5)).toBeLessThan(1);
  expect(stepAt(5, 5)).toBeCloseTo(2 ** 0.9);
  expect(stepAt(5.25, 5)).toBeCloseTo(2 ** 0.9);
  expect(steadyLight(-3, 0)).toBe(steadyLight(-1.25, 0));
  expect(steadyLight(14, 12)).toBe(1);
});
