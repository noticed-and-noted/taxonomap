/** What the richness map shows: its hex sizes and how they are coloured. No estimate is ever put in words or numbers. */
import type { HexLook } from '~/lib/map/hexValueLayer';
import { gridLevel } from '~/lib/map/occGrid';
import { nice } from '~/lib/ramp';
import { HEX_LEVELS, type HexLevel } from './groupMaps';

/** What the hexes are coloured by: how well recorded each is, or how many species it is likely to hold. */
export const RICHNESS_COLOURS = ['recorded', 'species'] as const;
export type RichnessColour = (typeof RICHNESS_COLOURS)[number];

/** The hexagon sizes a viewer can pick, as Explore's grid levels: one that follows the zoom, then the finest first. */
export const RICHNESS_SIZES = ['auto', '6', '5', '4', '3', '2'] as const;
export type RichnessSize = (typeof RICHNESS_SIZES)[number];

const [COARSEST_LEVEL] = HEX_LEVELS;
const FINEST_LEVEL = HEX_LEVELS.at(-1)!;
/** The sizes' names, for the panel's narrow control and for screen readers. */
export const SIZE_NAMES: Readonly<Record<RichnessSize, { label: string; spokenLabel: string }>> = {
  auto: { label: 'Auto', spokenLabel: 'Follow the zoom' },
  6: { label: 'XS', spokenLabel: 'Extra small' },
  5: { label: 'S', spokenLabel: 'Small' },
  4: { label: 'M', spokenLabel: 'Medium' },
  3: { label: 'L', spokenLabel: 'Large' },
  2: { label: 'XL', spokenLabel: 'Extra large' },
};

/** How many levels finer than the zoom a picked size can be. Any more, and there are too many to load and draw smoothly. */
const FINEST_PAST_ZOOM = 1.35;

/** The level a picked size stands for; none for the one that follows the zoom. */
export function pickedLevel(size: RichnessSize): HexLevel | undefined {
  return size === 'auto' ? undefined : (Number(size) as HexLevel);
}

/** What the map shows: where it is centred, how far in, and its size in pixels. */
export interface MapView {
  lat: number;
  zoom: number;
  width: number;
  height: number;
}

/**
 * The level of the hexagons to draw: the one Explore shows for the view, as far as the maps go, or the size picked.
 * @param size The viewer's pick. Zoomed too far out for it, the hexagons are the next size up that fits.
 */
export function hexLevelAt({ lat, zoom, width, height }: MapView, size: RichnessSize): HexLevel {
  const shown = gridLevel(zoom, lat, width, height);
  const picked = pickedLevel(size);
  const wanted = picked ? Math.min(picked, Math.max(shown, Math.floor(zoom + FINEST_PAST_ZOOM))) : shown;
  return Math.min(FINEST_LEVEL, Math.max(COARSEST_LEVEL, wanted)) as HexLevel;
}

/** A hex holds about this many times the species of one a level finer. */
const LEVEL_STEP = 1.33;
/** The level the bake fits each group's colours at. */
const REFERENCE_LEVEL = 4;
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
): { colours: Colour[]; bins: number[]; measure: HexLook['measure'] } {
  if (colour === 'species') return { colours: [...ramp], bins, measure: 'species' };
  const steps = stepColours(ramp);
  return { colours: ramp.map((_stop, index) => steps[index] ?? steps.at(-1)!), bins: STEP_BINS, measure: 'step' };
}
