/**
 * The dots trial: every place with a record as a dot, in place of Explore's hexagons (`?dots=1`). The tiles are baked,
 * for every record and for each of the What filter's quick groups, so the dots can follow one group picked and no other
 * filter: with any other set, the hexagons come back.
 */
import { atom, computed } from 'nanostores';
import type { OccurrenceFilter } from '~/lib/gbif';
import { EVERY_DOT, type DotTotals } from '~/lib/map/dotTiles';
import { $occurrenceFilter } from './filters';
import { $mode } from './mode';
import { TAXON_GROUPS, type TaxonGroup } from './taxon';
import { codecs, urlAtom } from './url-sync';

/** Whether the viewer has asked for dots. */
export const $dots = urlAtom(codecs.bool('dots', { scope: 'map' }));

/** The set of dots for a filter: every record's for none, a quick group's for its taxa alone, else null. */
function dotSetFor({ taxonKeys = [], ...others }: OccurrenceFilter): string | null {
  if (Object.keys(others).length > 0) return null;
  if (taxonKeys.length === 0) return EVERY_DOT;
  const isPicked = ({ taxa }: TaxonGroup) =>
    taxa.length === taxonKeys.length && taxa.every(({ key }) => taxonKeys.includes(key));
  // The bake names the groups as the filter does (`KINDS` in scripts/dots/places.py).
  return TAXON_GROUPS.find(isPicked)?.label.toLowerCase() ?? null;
}

/** The groups asked for that the bake turned out not to have. */
export const $missingDotSets = atom<readonly string[]>([]);

/** The set of dots that draws the map, or null while the hexagons do. */
export const $dotSet = computed([$dots, $mode, $occurrenceFilter, $missingDotSets], (isOn, mode, filter, missing) => {
  const dotSet = isOn && mode === 'explore' ? dotSetFor(filter) : null;
  return dotSet !== null && missing.includes(dotSet) ? null : dotSet;
});

/** Whether the dots draw the map, so the records' hexes are neither shown nor loaded. */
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
