/**
 * How the dots look where MapLibre draws them: in the light theme, dark on paper, and in the dark theme in a browser that
 * can't draw their light (hdr/), in the same colours up to white.
 */
import type { ExpressionSpecification } from 'maplibre-gl';
import type { Theme } from '~/lib/basemaps';
import { currentTheme } from '~/lib/theme';
import { binsAt, showsEveryPlace } from './dotScale';
import { FINEST_DOT_ZOOM } from './dotTiles';
import { stepColours } from './hdr/lights';

/** A set of dots, by the name its files have, and its share of all the records. */
export interface DotSet {
  name: string;
  share: number;
  /** The theme to draw them in; the page's if not given. */
  theme?: Theme;
}

const themeOf = ({ theme }: Pick<DotSet, 'theme'>): Theme => theme ?? currentTheme();

/** Used before the tokens can be read: `--paper-dot-N`, few records to many. */
const PAPER_FALLBACK = ['#cfd9b0', '#a9c48c', '#7dab72', '#4f8f68', '#2b7462', '#14574f', '#083a38'] as const;
/** How solid each colour is on paper where dots are shared: fainter for few records, so busy land stands out from the sea. */
const SHARED_ON_PAPER = [0.2, 0.35, 0.6, 0.9, 1, 1, 1] as const;
const SOLID = [1, 1, 1, 1, 1, 1, 1] as const;

function paperColours(): string[] {
  const style = getComputedStyle(document.documentElement);
  return PAPER_FALLBACK.map((fallback, step) => style.getPropertyValue(`--paper-dot-${step}`).trim() || fallback);
}

/** The colour of each step of records, in the page's theme, among tiles of a zoom. */
export function dotColours(set: DotSet, tileZoom: number): string[] {
  return themeOf(set) === 'light' ? paperColours() : stepColours({ ...set, tileZoom });
}

/** How solid each of those colours is. */
export const dotOpacities = (tileZoom: number, theme: Theme = currentTheme()): readonly number[] =>
  theme === 'light' && !showsEveryPlace(tileZoom) ? SHARED_ON_PAPER : SOLID;

/** How a dot drawn without MapLibre's expressions looks, by its records, among tiles of a zoom. */
export function dotStyle(set: DotSet, tileZoom: number): (records: number) => { colour: string; opacity: number } {
  const colours = dotColours(set, tileZoom);
  const bins = binsAt(tileZoom, set.share);
  const opacities = dotOpacities(tileZoom, themeOf(set));
  return (records) => {
    const step = bins.filter((threshold) => records >= threshold).length;
    return { colour: colours[step]!, opacity: opacities[step]! };
  };
}

/** A value for each dot: the one its step of records has at its tile's zoom. */
export function byDot(
  share: number,
  valuesAt: (tileZoom: number) => readonly (string | number)[],
): ExpressionSpecification {
  const stepsAt = (tileZoom: number) => {
    const [first, ...others] = valuesAt(tileZoom);
    const steps = binsAt(tileZoom, share).flatMap((threshold, index) => [threshold, others[index]!]);
    return ['step', ['get', 'total'], first!, ...steps];
  };
  const coarser = [...Array(FINEST_DOT_ZOOM).keys()].map((tileZoom) => [tileZoom, stepsAt(tileZoom)]);
  return ['match', ['get', 'zoom'], ...coarser.flat(), stepsAt(FINEST_DOT_ZOOM)] as unknown as ExpressionSpecification;
}

/** The dots' colours, by their records. */
export const dotColour = (set: DotSet): ExpressionSpecification =>
  byDot(set.share, (tileZoom) => dotColours(set, tileZoom));

/** How solid the dots are, by their records. */
export const dotOpacity = (set: Pick<DotSet, 'share' | 'theme'>): ExpressionSpecification =>
  byDot(set.share, (tileZoom) => dotOpacities(tileZoom, themeOf(set)));
