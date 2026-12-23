/**
 * Analyse's Richness tab: which group's map to draw (`rg`, as `groupRef` names it), what colours it (`rc`), the size
 * of its hexagons (`rs`) and the one picked (`rh`), all in the URL, and how the map is getting on.
 */
import { atom } from 'nanostores';
import type { RichnessMapState } from '~/lib/map/richnessHexes';
import type { HexLevel } from '~/lib/richness/groupMaps';
import { RICHNESS_COLOURS, RICHNESS_SIZES } from '~/lib/richness/view';
import { codecs, urlAtom, type UrlCodec } from './url-sync';

/** A picked hexagon: a point in it, and its grid level. */
export type RichnessPoint = readonly [lng: number, lat: number, level: HexLevel];

const POINT_PATTERN = /^(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?),([2-6])$/;
const POINT_DECIMALS = 4;
/** Explore's grid ends here. */
const MOST_LATITUDE = 85;

const pointCodec: UrlCodec<RichnessPoint | null> = {
  key: 'rh',
  default: null,
  scope: 'map',
  parse(raw) {
    const match = POINT_PATTERN.exec(raw);
    if (!match || Math.abs(Number(match[2])) > MOST_LATITUDE) return undefined;
    return [Number(match[1]), Number(match[2]), Number(match[3]) as HexLevel];
  },
  // Never asked for the default (null): it is left out of the URL.
  serialize: (point) => point!.join(),
};

/** The group on the map; null for all life. */
export const $richnessGroup = urlAtom(
  codecs.string('rg', { scope: 'map', pattern: /^[A-Za-z-]+\.[a-z]+\.[A-Za-z-]+$/ }),
);
export const $richnessColour = urlAtom(
  codecs.enumOf('rc', RICHNESS_COLOURS, 'recorded', { scope: 'map', history: 'replace' }),
);
/** The hexagons' size; `auto` follows the zoom. */
export const $richnessSize = urlAtom(codecs.enumOf('rs', RICHNESS_SIZES, 'auto', { scope: 'map', history: 'replace' }));
export const $richnessHex = urlAtom(pointCodec);

/** Whether the panel lists the groups to pick from while a hexagon is picked, in place of its details. */
export const $richnessPicking = atom(false);

/** Set when a control outside the tab opens it, for the tab to take the keyboard focus that control loses. */
export const $richnessTakesFocus = atom(false);

/** How the map is getting on, published by it. */
export const $richnessMap = atom<RichnessMapState>({ status: 'loading', level: 2, widthKm: 0 });

/** Raised to try again after a failed load. */
export const $richnessAttempt = atom(0);

/** Tries whatever failed again: the list of groups, the map and the picked hexagon. */
export function retryRichness(): void {
  $richnessAttempt.set($richnessAttempt.get() + 1);
}

/** Picks the hexagon at a point, or none, and shows it rather than the groups. */
export function pickRichnessHex(point: RichnessPoint | null): void {
  $richnessPicking.set(false);
  $richnessHex.set(
    point && [Number(point[0].toFixed(POINT_DECIMALS)), Number(point[1].toFixed(POINT_DECIMALS)), point[2]],
  );
}

/** Maps a group, going back to the picked hexagon if there is one. */
export function pickRichnessGroup(reference: string | null): void {
  $richnessPicking.set(false);
  $richnessGroup.set(reference);
}
