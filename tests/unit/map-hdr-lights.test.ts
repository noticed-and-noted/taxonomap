/** The light of the HDR mode's dots by their records. */
import { dotLights, LIGHT_NUMBERS, LIGHTS, legendColours, peakRecords, type LightOptions } from '~/lib/map/hdr/lights';
import { DEFAULT_HDR_LOOK, type HdrLook } from '~/stores/hdr-look';

const RAMP = ['#053c49', '#12506b', '#2a6f6b', '#4a8f62', '#86b05a', '#c4cf78', '#f2edc4'];

const optionsFor = (look: Partial<HdrLook> = {}, name = 'all'): LightOptions => ({
  look: { ...DEFAULT_HDR_LOOK, ...look },
  name,
  tileZoom: 5,
  share: 1,
  ramp: RAMP,
});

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
  for (const isFullRange of [true, false]) {
    const faintest = [7, 8, 9, 10, 11, 12].map((tileZoom) =>
      brightnessOf(lightsOf({ ...optionsFor({ isFullRange }), tileZoom })[0]!),
    );
    expect(faintest[0]).toBe(faintest[1]);
    faintest.slice(2).forEach((light, index) => {
      expect(light).toBeGreaterThan(faintest[index + 1]!);
      expect(light).toBeLessThan(2 * faintest[index + 1]!);
    });
  }
  expect([8, 9, 10, 11, 12].map((tileZoom) => peakRecords(tileZoom, 1))).toEqual([
    50_000, 79_000, 250_000, 790_000, 2_500_000,
  ]);
});

it('takes the ramp’s steps without the full range, with only the busiest past white', () => {
  const brightness = lightsOf(optionsFor({ isFullRange: false })).map(brightnessOf);
  // Seven colours, the last with three lights.
  expect(new Set(brightness.map((light) => light.toFixed(3))).size).toBe(9);
  expect(brightness.at(-1)).toBeCloseTo(6);
  expect(brightness.filter((light) => light > 1).length).toBeLessThan(LIGHTS / 2);
});

it('is as strong as asked', () => {
  const usual = lightsOf(optionsFor());
  const strong = lightsOf(optionsFor({ strength: 2 }));
  expect(brightnessOf(strong[100]!)).toBeCloseTo(2 * brightnessOf(usual[100]!), 4);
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

it('gives a group its own colour, or heat with that off', () => {
  const [red, , blue] = lightsOf(optionsFor({}, 'birds'))[0]!;
  expect(blue).toBeGreaterThan(red!);
  const off = dotLights(optionsFor({ hasGroupColours: false }, 'birds'));
  expect(off).toEqual(dotLights(optionsFor()));
});

it('takes the map’s colours without heat, blended or in steps', () => {
  const blended = lightsOf(optionsFor({ hasHeat: false }));
  const stepped = lightsOf(optionsFor({ hasHeat: false, isFullRange: false }));
  for (const [red, , blue] of [blended[0]!, stepped[0]!]) expect(blue).toBeGreaterThan(red!);
});

it('is brightest at 25 times the last colour’s records', () => {
  expect(peakRecords(5, 1)).toBe(500_000);
});

it('gives the legend colours a style sheet takes, white for what is past it', () => {
  const colours = legendColours(optionsFor(), 5);
  expect(colours).toHaveLength(5);
  expect(colours.at(-1)).toBe('rgb(255 255 255)');
  expect(colours[0]).toMatch(/^rgb\(\d+ \d+ \d+\)$/);
  const [faintest] = legendColours(optionsFor({ strength: 0.25 }), 2);
  expect(faintest).toMatch(/^rgb\(\d \d+ \d+\)$/);
});
