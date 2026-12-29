/**
 * The dots trial: every place with a record as a dot, in place of Explore's hexagons (`?dots=1`) or over GIS mode's
 * (`?gd=`). The tiles are baked, for every record and for each of the What filter's quick groups, so in Explore the dots
 * can follow one group picked and no other filter: with any other set, the hexagons come back.
 */
import { atom, computed } from 'nanostores';
import { EVERY_DOT, type DotTotals } from '~/lib/map/dotTiles';
import { $exploreDotSet } from './dot-choice';
import { $dotsLayer, $layers } from './gis';
import { $mode } from './mode';

/** The groups asked for that the bake turned out not to have. */
export const $missingDotSets = atom<readonly string[]>([]);

/** The set of dots the mode asks for: Explore's by its filters, or GIS mode's layer's. */
const $askedDotSet = computed([$mode, $exploreDotSet, $dotsLayer], (mode, exploreSet, { set, isOn }) => {
  if (mode === 'gis') return isOn ? set : null;
  return mode === 'explore' ? exploreSet : null;
});

/** The set of dots on the map, or null for none. */
export const $dotSet = computed([$askedDotSet, $missingDotSets], (asked, missing) =>
  asked !== null && missing.includes(asked) ? null : asked,
);

const PERCENT = 100;

/** How the dots are drawn: all in one colour over GIS mode's hexagons, whose colours theirs would be lost in, and how strongly. */
export const $dotInk = computed([$mode, $layers, $dotsLayer], (mode, layers, { strength }) => {
  if (mode !== 'gis') return { isPlain: false, strength: 1 };
  return { isPlain: layers.some(({ isOn }) => isOn), strength: strength / PERCENT };
});

/** Whether the dots are on the map, so the records' hexes are neither shown nor loaded. */
export const $dotsDrawMap = computed($dotSet, (dotSet) => dotSet !== null);

/** How the dots are getting on, and what they hold once known. */
export interface DotsState {
  status: 'loading' | 'ready' | 'failed';
  /** The set of dots drawn, and what it holds. */
  name: string;
  totals: DotTotals | null;
}
export const $dotsState = atom<DotsState>({ status: 'loading', name: EVERY_DOT, totals: null });

/** The zoom of the tiles the dots are drawn from, which sets what their colours stand for. */
export const $dotTileZoom = atom(0);

/** Counts the times the viewer has asked to try again. */
export const $dotsAttempt = atom(0);

/** Asks for the dots again after they failed. */
export const retryDots = (): void => $dotsAttempt.set($dotsAttempt.get() + 1);
