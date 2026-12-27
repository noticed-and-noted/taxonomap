/**
 * How the dots are coloured: the records each colour starts from, which rise as the map zooms out and a dot stands for
 * more places, and how solid it is.
 */
import type { ExpressionSpecification } from 'maplibre-gl';
import { formatCount, rampColors } from '~/lib/ramp';
import { FINEST_DOT_ZOOM } from './dotTiles';

type Bins = readonly [number, number, number, number, number, number];

/** How large MapLibre draws a dot tile, in px. Half its usual 512, so a screen takes tiles one zoom finer than its own. */
export const DOT_TILE_PX = 256;
const FULL_TILE_PX = 512;
/** How far past a step the map zooms before its dot tiles change. */
const ZOOM_SLACK = 0.25;

/**
 * The fewest records in each colour after the first, by the tiles' zoom. Set from the world's dots so that about half of
 * them, mostly at sea, take the first colour or two, and the last is kept for the busiest in a hundred or so.
 */
const SHARED_BINS: Record<number, Bins> = {
  0: [200, 2_000, 20_000, 100_000, 500_000, 2_000_000],
  1: [50, 500, 5_000, 20_000, 100_000, 500_000],
  2: [20, 200, 2_000, 10_000, 50_000, 200_000],
  3: [10, 100, 1_000, 5_000, 20_000, 100_000],
  4: [10, 50, 500, 2_000, 10_000, 50_000],
  5: [5, 50, 200, 1_000, 5_000, 20_000],
  6: [5, 20, 100, 500, 2_000, 10_000],
  7: [5, 20, 50, 200, 1_000, 5_000],
  8: [2, 10, 50, 100, 500, 2_000],
  9: [2, 5, 20, 50, 200, 1_000],
};
const FINEST_BINS = 9;
/** Places drawn one by one. Most have one record, so it has a colour of its own. */
const PLACE_BINS: Bins = [2, 10, 100, 1_000, 10_000, 100_000];

/** How solid each colour is where dots are shared: fainter for few records, so that busy land stands out from the sea. */
const SHARED_OPACITIES = [0.2, 0.35, 0.6, 0.9, 1, 1, 1] as const;
const PLACE_OPACITIES = [1, 1, 1, 1, 1, 1, 1] as const;

/**
 * The zoom of the dot tiles a map shows at its own zoom. Panning a globe north or south changes its zoom a little, so
 * the tiles last shown stay until the zoom is well past the next step: each step recolours every dot.
 * @param shown The zoom of the tiles the map shows already, if any.
 */
export function dotTileZoom(mapZoom: number, shown?: number): number {
  const finer = mapZoom + Math.log2(FULL_TILE_PX / DOT_TILE_PX);
  const isNearShown = shown !== undefined && finer > shown - ZOOM_SLACK && finer < shown + 1 + ZOOM_SLACK;
  return isNearShown ? shown : Math.min(FINEST_DOT_ZOOM, Math.max(0, Math.floor(finer)));
}

/** Whether the tiles at a zoom have a dot for every place, and count records rounded to a grid square. */
export const showsEveryPlace = (tileZoom: number): boolean => tileZoom >= FINEST_DOT_ZOOM;

function binsAt(tileZoom: number): Bins {
  if (showsEveryPlace(tileZoom)) return PLACE_BINS;
  return SHARED_BINS[Math.min(FINEST_BINS, tileZoom)]!;
}

/** Each colour's fewest records, as the legend says them, for the tiles at a zoom. */
export const dotLabels = (tileZoom: number): string[] => [1, ...binsAt(tileZoom)].map(formatCount);

/** How solid each colour is, as the legend shows it, for the tiles at a zoom. */
export const dotOpacities = (tileZoom: number): readonly number[] =>
  showsEveryPlace(tileZoom) ? PLACE_OPACITIES : SHARED_OPACITIES;

/** A value for each dot: the one its colour has at its tile's zoom. */
function byDot(valuesAt: (tileZoom: number) => readonly (string | number)[]): ExpressionSpecification {
  const stepsAt = (tileZoom: number) => {
    const [first, ...others] = valuesAt(tileZoom);
    const steps = binsAt(tileZoom).flatMap((threshold, index) => [threshold, others[index]!]);
    return ['step', ['get', 'total'], first!, ...steps];
  };
  const coarser = [...Array(FINEST_DOT_ZOOM).keys()].map((tileZoom) => [tileZoom, stepsAt(tileZoom)]);
  return ['match', ['get', 'zoom'], ...coarser.flat(), stepsAt(FINEST_DOT_ZOOM)] as unknown as ExpressionSpecification;
}

/** The dots' colours, by their records. */
export function dotColour(): ExpressionSpecification {
  const colours = rampColors();
  return byDot(() => colours);
}

/** How solid the dots are, by their records. */
export const dotOpacity = (): ExpressionSpecification => byDot(dotOpacities);
