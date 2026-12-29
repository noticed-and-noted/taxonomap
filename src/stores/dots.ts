/**
 * Dots mode's own state (`?dots=1`): which set of dots is drawn, what it holds and how it is loading. The tiles are
 * baked, for every record and for each of the What filter's one-tap groups, so the only filter here is one group.
 */
import { atom, computed } from 'nanostores';
import type { MapLook } from '~/lib/map/mapColors';
import { showsEveryPlace } from '~/lib/map/dotScale';
import { EVERY_DOT, type DotTotals } from '~/lib/map/dotTiles';
import { $dotLook } from './dot-look';
import { $selectedHex, $taxonKeys } from './explorer';
import { $mode } from './mode';
import { groupOf } from './taxon';

/** Whether the dots draw the map, so the records' hexes are neither shown nor loaded. */
export const $dotsDrawMap = computed($mode, (mode) => mode === 'dots');

/** The group whose dots alone are drawn; undefined for every record's. */
export const $dotGroup = computed($taxonKeys, groupOf);

/** The set of dots that draws the map; null outside Dots. The bake names the groups as the filter does (`KINDS` in scripts/dots/places.py). */
export const $dotSet = computed([$dotsDrawMap, $dotGroup], (isOn, group) =>
  isOn ? (group?.label.toLowerCase() ?? EVERY_DOT) : null,
);

/** What Dots changes in the map's own style. */
export const $dotMapLook = computed([$dotsDrawMap, $dotLook], (isDots, { hasNames }): MapLook => ({
  isDots,
  hasNames: !isDots || hasNames,
}));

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

/** Where the picked dot is on the map, in px from its top left; null with none picked, or with it behind the globe. */
export const $pickedDotAt = atom<{ x: number; y: number } | null>(null);

/** The town nearest the picked dot, as the basemap names it; null when none is near enough. */
export const $pickedDotTown = atom<string | null>(null);

/** The outline of the grid square the picked place's records are rounded to, which the map draws; null for none. */
export const $roundedSquare = atom<[number, number][] | null>(null);

/** Whether a dot of the tiles at a zoom is one place, whose records can be read. */
export const $isPlacePicked = computed($selectedHex, (picked) => showsEveryPlace(picked?.[2] ?? 0));
