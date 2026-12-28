/** The light of each dot in the HDR mode, by its records: how bright, and which colour. */
import { binsAt } from '../dotScale';
import { FINEST_DOT_ZOOM } from '../dotTiles';
import { parseHexColour, type Rgb } from '../hexValueLayer';
import type { HdrLook } from '~/stores/hdr-look';

/** How many lights the shader's table holds, from one record to the most. */
export const LIGHTS = 256;
/** Numbers for each light: red, green, blue and one unused, as WebGPU spaces them. */
export const LIGHT_NUMBERS = 4;

/** The busiest place's light, where 1 is the screen's white. */
const BRIGHTEST = 8;
/** With the full range off, the busiest dots still shine: from so many times the last colour's records, so bright. */
const SHINING = [
  { times: 25, light: 6 },
  { times: 5, light: 3 },
  { times: 1, light: 1.3 },
] as const;
/** The most records lit differently, as times the last colour's least. */
const PEAK_TIMES = 25;
/** The legend names the peak, so it is a round number. */
const PEAK_DIGITS = 2;
/**
 * How the dots brighten with their records. Zoomed out they cover busy land, so most are kept dark for the busiest to
 * stand out. Close in each place is a dot apart, where most have one record, which should still be seen.
 * Between the two they blend, or dots with few records would go out as the map zooms past the step.
 * `steps` are the ramp's colours without the full range.
 */
const SHARED_CURVE = { faintest: 0.006, steepness: 1.5, steps: [0.01, 0.03, 0.08, 0.2, 0.45, 0.8] } as const;
const PLACE_CURVE = { faintest: 0.06, steepness: 1, steps: [0.06, 0.1, 0.2, 0.35, 0.55, 0.8] } as const;
/** The finest tiles lit wholly by the shared curve; past it each zoom is nearer the places' one. */
const LAST_SHARED_ZOOM = 8;

/** Colour with heat: forest green, through gold, to white. */
const HEAT = ['#1d6b45', '#3f9a4c', '#c9a52f', '#ffbe55', '#ffffff'] as const;
/** A group's own colour, by its set of dots. */
const GROUP_COLOURS: Record<string, string> = {
  birds: '#4aa8ff',
  mammals: '#ff9d4d',
  reptiles: '#a8d84a',
  amphibians: '#3fe0a0',
  fish: '#35d0e8',
  insects: '#ffd23f',
  arachnids: '#ff6b57',
  molluscs: '#d9a6ff',
  crustaceans: '#ff7fa8',
  plants: '#5fdc5a',
  mosses: '#9fc46a',
  fungi: '#c77dff',
};
/** How far a group's colour turns white in its busiest places, so that they look hotter as well as brighter. */
const GROUP_WHITENING = 0.55;

/** The parts of the look that set the lights. */
export type LightLook = Pick<HdrLook, 'isFullRange' | 'hasHeat' | 'hasGroupColours' | 'strength'>;

/** What the dots stand for, and how they should look. */
export interface LightOptions {
  look: LightLook;
  /** The set of dots, by the name its files have. */
  name: string;
  tileZoom: number;
  /** The set's share of all the records. */
  share: number;
  /** The map's colours, few records first. */
  ramp: readonly string[];
}

/** How far tiles of a zoom are from the shared curve (0) to the places' one (1). */
const closenessOf = (tileZoom: number): number =>
  Math.min(1, Math.max(0, (tileZoom - LAST_SHARED_ZOOM) / (FINEST_DOT_ZOOM - LAST_SHARED_ZOOM)));

/** A number a share of the way from one to another, by ratio, as both light and records are judged. */
const blend = (from: number, to: number, share: number): number => from ** (1 - share) * to ** share;

/** The records that have the brightest light, among tiles of a zoom. */
export function peakRecords(tileZoom: number, share: number): number {
  const [shared, places] = [tileZoom, FINEST_DOT_ZOOM].map((zoom) => binsAt(zoom, share).at(-1)! * PEAK_TIMES);
  return Number(blend(shared!, places!, closenessOf(tileZoom)).toPrecision(PEAK_DIGITS));
}

const toLight = (value: number) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
const fromLight = (light: number) => (light <= 0.0031308 ? light * 12.92 : 1.055 * light ** (1 / 2.4) - 0.055);

/** A light with its strongest part raised to 1. */
function atFull([red, green, blue]: Rgb): Rgb {
  const strongest = Math.max(red, green, blue);
  return [red / strongest, green / strongest, blue / strongest];
}

/** A colour without its brightness: its light, with the strongest part at 1. */
function hueOf(colour: string): Rgb {
  return atFull(parseHexColour(colour).map(toLight) as unknown as Rgb);
}

/** A hue a share of the way from one to another. */
const mix = (from: Rgb, to: Rgb, share: number): Rgb =>
  atFull([
    from[0] + (to[0] - from[0]) * share,
    from[1] + (to[1] - from[1]) * share,
    from[2] + (to[2] - from[2]) * share,
  ]);

/** The hue a share of the way along some colours, blended from one to the next. */
function hueAlong(colours: readonly string[], along: number): Rgb {
  const at = along * (colours.length - 1);
  const from = Math.min(Math.floor(at), colours.length - 2);
  return mix(hueOf(colours[from]!), hueOf(colours[from + 1]!), at - from);
}

/** The step of the ramp a number of records is in. */
const stepOf = (records: number, { tileZoom, share }: LightOptions) =>
  binsAt(tileZoom, share).filter((least) => records >= least).length;

function hueAt(along: number, records: number, options: LightOptions): Rgb {
  const { look, name, ramp } = options;
  const group = look.hasGroupColours ? GROUP_COLOURS[name] : undefined;
  if (group) return mix(hueOf(group), [1, 1, 1], GROUP_WHITENING * along ** 3);
  if (look.hasHeat) return hueAlong(HEAT, along);
  return look.isFullRange ? hueAlong(ramp, along) : hueOf(ramp[stepOf(records, options)]!);
}

function brightnessAt(along: number, records: number, options: LightOptions): number {
  const closeness = closenessOf(options.tileZoom);
  if (options.look.isFullRange) {
    const faintest = blend(SHARED_CURVE.faintest, PLACE_CURVE.faintest, closeness);
    const steepness = blend(SHARED_CURVE.steepness, PLACE_CURVE.steepness, closeness);
    return faintest * (BRIGHTEST / faintest) ** (along ** steepness);
  }
  const lastLeast = binsAt(options.tileZoom, options.share).at(-1)!;
  const shining = SHINING.find(({ times }) => records >= lastLeast * times);
  if (shining) return shining.light;
  const step = stepOf(records, options);
  return blend(SHARED_CURVE.steps[step]!, PLACE_CURVE.steps[step]!, closeness);
}

/** The light of dots from one record to `peakRecords`, evenly by the size of the number. */
export function dotLights(options: LightOptions): Float32Array<ArrayBuffer> {
  const peak = peakRecords(options.tileZoom, options.share);
  const lights = new Float32Array(LIGHTS * LIGHT_NUMBERS);
  for (let index = 0; index < LIGHTS; index++) {
    const along = index / (LIGHTS - 1);
    // Rounding would leave the last just under the peak.
    const records = index === LIGHTS - 1 ? peak : peak ** along;
    const brightness = brightnessAt(along, records, options) * options.look.strength;
    const light = hueAt(along, records, options).map((part) => part * brightness);
    lights.set(light, index * LIGHT_NUMBERS);
  }
  return lights;
}

/** A light as a style sheet's colour, for the legend: what is brighter than white shows as white. */
function cssOf(light: Float32Array): string {
  const parts = [...light.subarray(0, 3)].map((part) => Math.round(255 * fromLight(Math.min(1, part))));
  return `rgb(${parts.join(' ')})`;
}

/** Colours along the lights, for the legend's gradient. */
export function legendColours(options: LightOptions, count: number): string[] {
  const lights = dotLights(options);
  return [...Array(count).keys()].map((index) => {
    const light = Math.round((index / (count - 1)) * (LIGHTS - 1));
    return cssOf(lights.subarray(light * LIGHT_NUMBERS, (light + 1) * LIGHT_NUMBERS));
  });
}
