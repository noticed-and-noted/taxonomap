/** The light of each dot in the dark theme, by its records: how bright, and which colour. */
import { binsAt } from '../dotScale';
import { FINEST_DOT_ZOOM } from '../dotTiles';
import { parseHexColour, type Rgb } from '../hexColour';

/** How many lights the shader's table holds, from one record to the most. */
export const LIGHTS = 256;
/** Numbers for each light: red, green, blue and one unused, as WebGPU spaces them. */
export const LIGHT_NUMBERS = 4;

/** The busiest place's light, where 1 is the screen's white. */
const BRIGHTEST = 8;
/** The most records lit differently, as times the last colour's least. */
const PEAK_TIMES = 25;
/** The same for places drawn one by one, whose steps go up faster. Many more, and few places in a view would shine. */
const PLACE_PEAK_TIMES = 4;
/** The legend names the peak, so it is a round number. */
const PEAK_DIGITS = 2;
/**
 * How the dots brighten with their records. Zoomed out they cover busy land, so most are kept dark for the busiest to
 * stand out. Close in each place is a dot apart, where most have one record, which should still be seen.
 * Between the two they blend, or dots with few records would go out as the map zooms past the step.
 */
const SHARED_CURVE = { faintest: 0.006, steepness: 1.5 } as const;
const PLACE_CURVE = { faintest: 0.06, steepness: 1 } as const;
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

/** What the dots stand for. */
export interface LightOptions {
  /** The set of dots, by the name its files have. */
  name: string;
  tileZoom: number;
  /** The set's share of all the records. */
  share: number;
}

/** How far tiles of a zoom are from the shared curve (0) to the places' one (1). */
const closenessOf = (tileZoom: number): number =>
  Math.min(1, Math.max(0, (tileZoom - LAST_SHARED_ZOOM) / (FINEST_DOT_ZOOM - LAST_SHARED_ZOOM)));

/** A number a share of the way from one to another, by ratio, as both light and records are judged. */
const blend = (from: number, to: number, share: number): number => from ** (1 - share) * to ** share;

/** The records that have the brightest light, among tiles of a zoom. */
export function peakRecords(tileZoom: number, share: number): number {
  const places = binsAt(FINEST_DOT_ZOOM, share).at(-1)! * PLACE_PEAK_TIMES;
  if (tileZoom >= FINEST_DOT_ZOOM) return places;
  const shared = binsAt(tileZoom, share).at(-1)! * PEAK_TIMES;
  return Number(blend(shared, places, closenessOf(tileZoom)).toPrecision(PEAK_DIGITS));
}

/** How much brighter a view gets as its dots grow through one zoom, as a power of two: measured on the world's dots. */
const GROWTH = 0.9;
/** How far past either end of their own zoom tiles stay on the map. */
const PAST_ENDS = 0.25;
/** What is left to even out between zooms close in, where the light's curve changes: measured too. */
const LEVEL_LIGHT: Record<number, number> = { 9: 1.15, 10: 1.5, 11: 1.7 };

/**
 * How much to dim or brighten a tile's dots, to keep a view as bright as the map zooms. The dots grow with their tile, then
 * finer ones, half as large, take their place: without this a view brightens through each zoom, then halves at the step.
 */
export function steadyLight(dotZoom: number, tileZoom: number): number {
  // Places drawn one by one have a size of their own, which doesn't start again.
  if (tileZoom >= FINEST_DOT_ZOOM) return 1;
  // A map draws tiles one zoom finer than its own.
  const along = Math.min(1 + PAST_ENDS, Math.max(-PAST_ENDS, dotZoom + 1 - tileZoom));
  return (LEVEL_LIGHT[tileZoom] ?? 1) * 2 ** (GROWTH * (0.5 - along));
}

/** Without the straight part near black, which none of our colours reach. */
const toLight = (value: number) => ((value + 0.055) / 1.055) ** 2.4;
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

/** The light a share of the way from one record to the most. */
function lightAt(along: number, { name, tileZoom }: LightOptions): Rgb {
  const group = GROUP_COLOURS[name];
  const [red, green, blue] = group ? mix(hueOf(group), [1, 1, 1], GROUP_WHITENING * along ** 3) : hueAlong(HEAT, along);
  const closeness = closenessOf(tileZoom);
  const faintest = blend(SHARED_CURVE.faintest, PLACE_CURVE.faintest, closeness);
  const steepness = blend(SHARED_CURVE.steepness, PLACE_CURVE.steepness, closeness);
  const brightness = faintest * (BRIGHTEST / faintest) ** (along ** steepness);
  return [red * brightness, green * brightness, blue * brightness];
}

/** The light of dots from one record to `peakRecords`, evenly by the size of the number. */
export function dotLights(options: LightOptions): Float32Array<ArrayBuffer> {
  const lights = new Float32Array(LIGHTS * LIGHT_NUMBERS);
  for (let index = 0; index < LIGHTS; index++)
    lights.set(lightAt(index / (LIGHTS - 1), options), index * LIGHT_NUMBERS);
  return lights;
}

/** Light up to here shows as it is on a screen that stops at white; brighter light eases towards white. */
const SOFT_FROM = 0.7;
const SOFTNESS = 1.6;
const WHITENING = { power: 0.6, most: 0.85 } as const;

/** A light as a style sheet's colour, as a screen that stops at white shows it: the shader's `up_to_white`, in script. */
function cssOf(light: Rgb): string {
  const strongest = Math.max(...light);
  const eased =
    strongest > SOFT_FROM
      ? SOFT_FROM + (1 - SOFT_FROM) * (1 - Math.exp(-(strongest - SOFT_FROM) / SOFTNESS))
      : strongest;
  const past = Math.min(1, Math.max(0, (strongest - 1) / (BRIGHTEST - 1)));
  const whiteness = past ** WHITENING.power * WHITENING.most;
  const shown = light.map((part) => (part / strongest) * eased * (1 - whiteness) + eased * whiteness);
  const pairs = shown.map((part) =>
    Math.round(255 * fromLight(part))
      .toString(16)
      .padStart(2, '0'),
  );
  return `#${pairs.join('')}`;
}

/** Colours along the lights, for the legend's gradient. */
export const legendColours = (options: LightOptions, count: number): string[] =>
  [...Array(count).keys()].map((index) => cssOf(lightAt(index / (count - 1), options)));

/** The colours of the dots in steps, for a browser that can't draw their light: each as the middle of its step has it. */
export function stepColours(options: LightOptions): string[] {
  const peak = peakRecords(options.tileZoom, options.share);
  const least = [1, ...binsAt(options.tileZoom, options.share), peak];
  return least.slice(0, -1).map((from, step) => {
    const middle = Math.log(Math.sqrt(from * least[step + 1]!));
    return cssOf(lightAt(Math.min(1, middle / Math.log(peak)), options));
  });
}
