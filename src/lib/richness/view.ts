/** What the richness map shows: its hex sizes and how they are coloured. No estimate is ever put in words or numbers. */
import type { HexLook } from '~/lib/map/hexValueLayer';
import { nice } from '~/lib/ramp';
import type { HexLevel } from './groupMaps';

/** What the hexes are coloured by: how well recorded each is, or how many species it is likely to hold. */
export const RICHNESS_COLOURS = ['recorded', 'species'] as const;
export type RichnessColour = (typeof RICHNESS_COLOURS)[number];

/** How wide each resolution's hexes are, on average. */
export const HEX_WIDTH_KM: Record<HexLevel, number> = { 2: 317, 3: 120, 4: 45, 5: 17 };

/** The hex sizes a viewer can pick, as H3 resolutions: one that follows the zoom, then the finest first. */
export const RICHNESS_SIZES = ['auto', '5', '4', '3', '2'] as const;
export type RichnessSize = (typeof RICHNESS_SIZES)[number];

/** Hexes that follow the zoom are drawn at least this wide. */
const LEAST_PIXELS = 14;
/** Hexes of a size the viewer picked can be this narrow. Any less, and there are too many to load and draw smoothly. */
const LEAST_PICKED_PIXELS = 8;
/** A pixel at zoom 0 on the equator. */
const KM_PER_PIXEL = 78.27;
const FINEST_FIRST: readonly HexLevel[] = [5, 4, 3];

/** The resolution a picked size stands for; none for the one that follows the zoom. */
export function pickedLevel(size: RichnessSize): HexLevel | undefined {
  return size === 'auto' ? undefined : (Number(size) as HexLevel);
}

/**
 * The finest resolution whose hexes are wide enough on screen, and no finer than the size picked.
 * @param size The viewer's pick. Zoomed too far out for it, the hexes are the next size up that fits.
 */
export function hexLevelAt(lat: number, zoom: number, size: RichnessSize): HexLevel {
  const finest = pickedLevel(size);
  const leastPixels = finest ? LEAST_PICKED_PIXELS : LEAST_PIXELS;
  // The globe is drawn at its true size, so a zoom shows more detail away from the equator than on a flat map.
  const kmPerPixel = (KM_PER_PIXEL * Math.cos((lat * Math.PI) / 180)) / 2 ** zoom;
  const isDrawable = (level: HexLevel) => HEX_WIDTH_KM[level] / kmPerPixel >= leastPixels;
  return FINEST_FIRST.find((level) => level <= (finest ?? level) && isDrawable(level)) ?? 2;
}

/** A hex holds about this many times the species of one a resolution finer. */
const LEVEL_STEP = 1.5;
/** The resolution the bake fits each group's colours at. */
const REFERENCE_LEVEL = 3;
/** Fewer would leave colours with no species between them. */
const LEAST_PEAK = 7;
const RICHNESS_SHARES = [0.1, 0.25, 0.4, 0.55, 0.7, 0.85];
const TWO_FIGURES = 10;

/** Rounds to two significant figures. */
function tidy(value: number): number {
  const step = Math.max(1, nice(value / TWO_FIGURES / 2));
  return Math.max(1, Math.round(value / step) * step);
}

/**
 * Where each colour after the first starts, in likely species.
 * @param peak The richness the group's colours are fitted to (`GroupTable.peaks`), so they hold still as the map moves.
 */
export function speciesBins(peak: number, level: HexLevel): number[] {
  const top = Math.max(LEAST_PEAK, peak * LEVEL_STEP ** (REFERENCE_LEVEL - level));
  return RICHNESS_SHARES.map((share) => tidy(top * share));
}

/** Which of the map's seven colours each step takes, "not well recorded" first. */
const STEP_STOPS = [0, 2, 4, 6];
/** Between the steps, which are 1 to 4. The layer takes six, so the last ones are past any step. */
const STEP_BINS = [1.5, 2.5, 3.5, 9, 9, 9];

/** The colours for the steps, "not well recorded" first. */
export function stepColours<Colour>(ramp: readonly Colour[]): Colour[] {
  return STEP_STOPS.map((stop) => ramp[stop]!);
}

/**
 * How the hexes are coloured.
 * @param ramp The map's seven colours.
 * @param bins From `speciesBins`; the steps have their own.
 */
export function coloursFor<Colour>(
  colour: RichnessColour,
  ramp: readonly Colour[],
  bins: number[],
): { colours: Colour[]; bins: number[]; isByStep: HexLook['isByStep'] } {
  if (colour === 'species') return { colours: [...ramp], bins, isByStep: false };
  const steps = stepColours(ramp);
  return { colours: ramp.map((_stop, index) => steps[index] ?? steps.at(-1)!), bins: STEP_BINS, isByStep: true };
}
