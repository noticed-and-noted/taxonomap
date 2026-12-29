/**
 * How the dots are coloured: the records each colour starts from, which rise as the map zooms out and a dot stands for
 * more places, and how solid it is.
 */
import type { ExpressionSpecification } from 'maplibre-gl';
import { formatCount, rampColors } from '~/lib/ramp';
import type { MapView } from '~/lib/richness/view';
import { FINEST_DOT_ZOOM } from './dotTiles';
import { fillZoom, zoomDrop } from './occGrid';

export type Bins = readonly [number, number, number, number, number, number];

/** How large MapLibre draws a dot tile, in px. Half its usual 512, so a screen takes tiles one zoom finer than its own. */
const DOT_TILE_PX = 256;
const FULL_TILE_PX = 512;
/** How far past a step the map zooms before its dot tiles change. */
const ZOOM_SLACK = 0.25;
/** Up to this latitude the zoom MapLibre gives a globe suits its dots. Past it, it is too low for the rest of the view. */
const EVEN_TO_LAT = 50;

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

/** What the dots are drawn in. */
export interface DotInk {
  /** One colour for the shared dots; null for the ramp's, by their records, which places drawn one by one always have. */
  plain: string | null;
  /** How strongly, from 0 to 1. */
  strength: number;
}
export const RAMP_INK: DotInk = { plain: null, strength: 1 };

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

/**
 * A globe's zoom, for choosing its dot tiles. MapLibre lowers the zoom as a globe is centred nearer a pole, by the scale
 * of the map there, though the globe stays the same size on screen. Seen whole from a pole, that thins out the dots of
 * every country in view, so this goes by the scale at the edge of the view nearest the equator instead. Close in, all of
 * the view has much the same scale, and the zoom is left as it is.
 */
export function globeDotZoom({ lat, zoom, width, height }: MapView): number {
  const centreLat = Math.abs(lat);
  const radiusShare = 2 ** (fillZoom(width, height) - zoom - zoomDrop(centreLat));
  const seenDegrees = (Math.asin(Math.min(1, radiusShare)) * 180) / Math.PI;
  const edgeLat = Math.min(centreLat, Math.max(EVEN_TO_LAT, centreLat - seenDegrees));
  return zoom + zoomDrop(centreLat) - zoomDrop(edgeLat);
}

/**
 * The tile size, in px, at which MapLibre picks the tiles of one zoom for a map: it works the zoom out from the size,
 * and below zoom 5 it takes no other word for it. The finest tiles keep their size, as the map zooms past them.
 */
export function dotTileSize(mapZoom: number, tileZoom: number): number {
  const midStep = FULL_TILE_PX * 2 ** (mapZoom - tileZoom - 0.5);
  return tileZoom < FINEST_DOT_ZOOM ? midStep : Math.min(DOT_TILE_PX, midStep);
}

/** Whether the tiles at a zoom have a dot for every place, and count records rounded to a grid square. */
export const showsEveryPlace = (tileZoom: number): boolean => tileZoom >= FINEST_DOT_ZOOM;

/**
 * The least records in each colour. A group with a small share of the records takes the steps of a finer zoom, where a
 * dot of all of them has fewer too: one zoom for each time it has a quarter as many.
 */
export function binsAt(tileZoom: number, share: number): Bins {
  if (showsEveryPlace(tileZoom)) return PLACE_BINS;
  const finerBy = Math.round(-Math.log2(share) / 2);
  return SHARED_BINS[Math.min(FINEST_BINS, tileZoom + finerBy)]!;
}

/**
 * Each colour's fewest records, as the legend says them, for the tiles at a zoom.
 * @param share The dots' share of all the records: 1, or less for a group's.
 */
export const dotLabels = (tileZoom: number, share: number): string[] =>
  [1, ...binsAt(tileZoom, share)].map(formatCount);

/** How solid each colour is, as the legend shows it, for the tiles at a zoom. */
export const dotOpacities = (tileZoom: number): readonly number[] =>
  showsEveryPlace(tileZoom) ? PLACE_OPACITIES : SHARED_OPACITIES;

/** The colours at a zoom: one for them all where solidity tells their records apart, as it doesn't for single places. */
function coloursAt(tileZoom: number, plain: string | null): readonly string[] {
  const colours = rampColors();
  return plain === null || showsEveryPlace(tileZoom) ? colours : colours.map(() => plain);
}

/** How a dot drawn without MapLibre's expressions looks, by its records, among tiles of a zoom. */
export function dotStyle(
  tileZoom: number,
  share: number,
  { plain, strength }: DotInk = RAMP_INK,
): (records: number) => { colour: string; opacity: number } {
  const colours = coloursAt(tileZoom, plain);
  const bins = binsAt(tileZoom, share);
  const opacities = dotOpacities(tileZoom);
  return (records) => {
    const step = bins.filter((threshold) => records >= threshold).length;
    return { colour: colours[step]!, opacity: opacities[step]! * strength };
  };
}

/** A value for each dot: the one its colour has at its tile's zoom. */
function byDot(share: number, valuesAt: (tileZoom: number) => readonly (string | number)[]): ExpressionSpecification {
  const stepsAt = (tileZoom: number) => {
    const [first, ...others] = valuesAt(tileZoom);
    const steps = binsAt(tileZoom, share).flatMap((threshold, index) => [threshold, others[index]!]);
    return ['step', ['get', 'total'], first!, ...steps];
  };
  const coarser = [...Array(FINEST_DOT_ZOOM).keys()].map((tileZoom) => [tileZoom, stepsAt(tileZoom)]);
  return ['match', ['get', 'zoom'], ...coarser.flat(), stepsAt(FINEST_DOT_ZOOM)] as unknown as ExpressionSpecification;
}

/** The dots' colours, by their records unless they share one. */
export const dotColour = (share: number, { plain }: DotInk = RAMP_INK): ExpressionSpecification =>
  byDot(share, (tileZoom) => coloursAt(tileZoom, plain));

/** How solid the dots are, by their records. */
export function dotOpacity(share: number, { strength }: DotInk = RAMP_INK): ExpressionSpecification {
  const opacity = byDot(share, dotOpacities);
  return strength === 1 ? opacity : ['*', strength, opacity];
}
