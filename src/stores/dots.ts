/**
 * The dots trial: every place with a record in the UK as a dot, in place of Explore's hexagons (`?dots=1`). The tiles are
 * baked from every record, so the dots can't follow the filters: with any set, the hexagons come back.
 */
import { atom, computed } from 'nanostores';
import type { DotIndex } from '~/lib/map/dotTiles';
import { $occurrenceFilter } from './filters';
import { $flyTo, $mapBounds } from './map-messages';
import { $mode } from './mode';
import { codecs, urlAtom } from './url-sync';

/** The UK, west, south, east and north, with Northern Ireland and Shetland. */
const UK_BOX = [-8.7, 49.8, 1.8, 60.9] as const;

/** Whether the viewer has asked for dots. */
export const $dots = urlAtom(codecs.bool('dots', { scope: 'map' }));

/** Whether the dots draw the map, so the records' hexes are neither shown nor loaded. */
export const $dotsDrawMap = computed(
  [$dots, $mode, $occurrenceFilter],
  (isOn, mode, filter) => isOn && mode === 'explore' && Object.keys(filter).length === 0,
);

/** How the dots are getting on, and what they hold once known. */
export interface DotsState {
  status: 'loading' | 'ready' | 'failed';
  index: Pick<DotIndex, 'places' | 'records' | 'snapshot'> | null;
}
export const $dotsState = atom<DotsState>({ status: 'loading', index: null });

/** The zoom of the tiles the dots are drawn from, which sets what their colours stand for. */
export const $dotTileZoom = atom(0);

/** Counts the times the viewer has asked to try again. */
export const $dotsAttempt = atom(0);

/** Asks for the dots again after they failed. */
export const retryDots = (): void => $dotsAttempt.set($dotsAttempt.get() + 1);

/** Whether the UK, all the trial covers, is out of the map's view. */
export const $isUkOutOfView = computed($mapBounds, (bounds) => {
  if (!bounds) return false;
  const [west, south, east, north] = UK_BOX;
  const [viewWest, viewSouth, viewEast, viewNorth] = bounds;
  return viewWest > east || viewEast < west || viewSouth > north || viewNorth < south;
});

/** Takes the map to the whole of the UK. */
export const flyToUk = (): void => $flyTo.set({ kind: 'bounds', bbox: UK_BOX });

/** Turns the dots on or off, going to the UK when they come on. */
export function setDots(isOn: boolean): void {
  $dots.set(isOn);
  if (isOn) flyToUk();
}
