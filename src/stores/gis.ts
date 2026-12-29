/** GIS mode's own state: its layers (in the address, with what is drawn), its panels, and what the map tells them. */
import { atom, computed } from 'nanostores';
import { DEFAULT_DOTS, decodeDots, encodeDots, type DotsLayer } from '~/lib/gis/dotsLayer';
import {
  DEFAULT_LAYERS,
  decodeLayers,
  encodeLayers,
  ratedGroup,
  showingOnly,
  type LayerSubject,
  type MapLayer,
} from '~/lib/gis/layers';
import type { TownName } from '~/lib/gis/naming';
import type { SpeciesList } from '~/lib/gis/speciesLists';
import { lastWholeYear } from '~/lib/gis/years';
import type { LngLat } from '~/lib/gbif/params';
import type { HexLevel } from '~/lib/richness/groupMaps';
import type { GeoBox, GridHex } from '~/lib/richness/hexGrid';
import { DOT_SETS } from './dot-choice';
import { bringDrawingBack, putDrawingAway } from './drawn';
import { codecs, urlAtom } from './url-sync';

/** GIS mode on the map page (`?gis=1`). */
export const $gisMode = urlAtom(codecs.bool('gis', { scope: 'map' }));

/** The map's layers, the top one first. */
export const $layers = urlAtom<readonly MapLayer[]>({
  key: 'gl',
  default: DEFAULT_LAYERS,
  scope: 'map',
  history: 'replace',
  parse: decodeLayers,
  serialize: encodeLayers,
});

const DOT_SET_NAMES = DOT_SETS.map(({ name }) => name);

/** The layer of dots over them. */
export const $dotsLayer = urlAtom<DotsLayer>({
  key: 'gd',
  default: DEFAULT_DOTS,
  scope: 'map',
  history: 'replace',
  parse: (text) => decodeDots(text, DOT_SET_NAMES),
  serialize: encodeDots,
});

/** Changes the layer of dots. */
export const changeDots = (change: Partial<DotsLayer>): void => $dotsLayer.set({ ...$dotsLayer.get(), ...change });

/** The group the panel's ratings are for, as a link names it; null for all life. */
export const $ratedGroup = computed($layers, ratedGroup);

/** Whether the coastline is drawn over the hexagons. */
export const $isCoastShown = atom(true);
/** Whether towns are named on the map. */
export const $areTownsShown = atom(true);
/** Whether the biggest gaps are numbered on the map. */
export const $areGapsMarked = atom(true);

export const GIS_TABS = ['overview', 'coverage', 'years', 'species'] as const;
export type GisTab = (typeof GIS_TABS)[number];
export const $gisTab = atom<GisTab>('overview');

export const TABLE_TABS = ['hexagons', 'areas', 'species'] as const;
export type TableTab = (typeof TABLE_TABS)[number];
export const $tableTab = atom<TableTab>('hexagons');
export const $isTableOpen = atom(false);

/** Which species the Species tab lists. */
export const $speciesList = atom<SpeciesList>('found');

/** The year compared with the five before it. */
export const $comparedYear = atom(lastWholeYear());

/** Whether the layers panel shows, on wide screens. */
export const $isLayersPanelOpen = atom(true);

/** The sheet up on a phone: only one fits. */
export const $gisSheet = atom<'details' | 'layers' | null>('details');

/** The size of the hexagons on the map, which the selection can set; null until the map says. */
export const $shownLevel = atom<HexLevel | null>(null);

/** The part of the map clear of the panels, and the size of hexagon that suits its zoom; null until the map says. */
export const $gisView = atom<{ box: GeoBox; level: HexLevel } | null>(null);

/** The hexagon under the pointer, or a row's in the table; null for none. */
export const $hoveredHex = atom<GridHex | null>(null);

/** The middle of the part of the map clear of the panels, and how much ground a pixel covers there. */
export const $gisCentre = atom<{ place: LngLat; kmPerPixel: number } | null>(null);

/** The towns the basemap names around here, to say where hexagons are. */
export const $towns = atom<readonly TownName[]>([]);

/** The gaps the panel lists, for the map to number. */
export const $listedGaps = atom<readonly GridHex[]>([]);

/** How the hexagons on the map are getting on. */
export const $gisMapStatus = atom<'loading' | 'ready' | 'failed'>('loading');

/** Something to tell the viewer over the map, such as what a file left out; null for nothing. */
export const $gisNotice = atom<string | null>(null);

/** Raised to try again after maps failed to load. */
export const $gisAttempt = atom(0);

/** Tries loading the maps again. */
export function retryGisMaps(): void {
  $gisAttempt.set($gisAttempt.get() + 1);
}

/** Shows one layer and no other, adding it if need be. */
export function showLayer(subject: LayerSubject): void {
  $layers.set(showingOnly($layers.get(), subject));
}

/** Shows how well recorded one group is. */
export const showGroup = (group: string | null): void => showLayer({ kind: 'recorded', group });

/** The layers as the mode was last left this visit. */
let leftLayers: readonly MapLayer[] = DEFAULT_LAYERS;
let leftDots: DotsLayer = DEFAULT_DOTS;

/** Leaves the mode, dropping its keys from the address and keeping its layers and drawing to come back to. */
export function exitGis(): void {
  leftLayers = $layers.get();
  leftDots = $dotsLayer.get();
  putDrawingAway();
  $gisMode.set(false);
  $layers.set(DEFAULT_LAYERS);
  $dotsLayer.set(DEFAULT_DOTS);
  $isTableOpen.set(false);
  $gisNotice.set(null);
  $hoveredHex.set(null);
  $gisSheet.set('details');
}

/**
 * Enters the mode as it was last left.
 * @param dotSet The dots Explore was showing, to show here too; null for none.
 */
export function enterGis(dotSet: string | null): void {
  $gisMode.set(true);
  $layers.set(leftLayers);
  $dotsLayer.set(dotSet === null ? leftDots : { ...leftDots, set: dotSet, isOn: true });
  bringDrawingBack();
}
