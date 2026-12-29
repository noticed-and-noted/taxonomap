/**
 * Which mode the map page is in: Explore (the filters and results), Dots, Near me, or Analyse.
 * Near me keeps its own `?near=1` key so old links still work; Dots adds `?dots=1` and Analyse `?analyse=1`.
 */
import { atom, computed } from 'nanostores';
import { SIDE_PANEL_QUERY } from '~/lib/breakpoints';
import { keepAnalyse, resetAnalyse, restoreAnalyse, type AnalyseChoices } from './analyse';
import { $mapView, $panel, $selectedHex, $taxonKeys, clearHexSelection, type MapView } from './explorer';
import {
  clearFilters,
  clearFiltersAnalyseLacks,
  FILTERS,
  isAnalyseFilter,
  restoreFilters,
  saveFilters,
  type FilterGroupId,
} from './filters';
import { $railOpen } from './map-messages';
import { $nearMode, exitNearMode } from './near';
import { groupOf } from './taxon';
import { codecs, settleLink, urlAtom } from './url-sync';

export const MAP_MODES = ['explore', 'dots', 'near', 'analyse'] as const;
export type MapMode = (typeof MAP_MODES)[number];

/** Analyse mode on the map page (`?analyse=1`). */
export const $analyseMode = urlAtom(codecs.bool('analyse', { scope: 'map' }));

/** Dots mode on the map page (`?dots=1`): every recorded place as a point of light. */
export const $dotsMode = urlAtom(codecs.bool('dots', { scope: 'map' }));

/** The current mode; if a hand-written link sets several keys, Near me wins, then Analyse. */
export const $mode = computed([$nearMode, $analyseMode, $dotsMode], (isNear, isAnalyse, isDots): MapMode => {
  if (isNear) return 'near';
  if (isAnalyse) return 'analyse';
  return isDots ? 'dots' : 'explore';
});

/**
 * The filter groups Analyse keeps: How, and Where for its location accuracy alone (FilterGroup hides the rest).
 * They narrow Migration's results through `$analyseKeptFilter`; Spread ignores them (see `$analyseFilter`).
 */
export const ANALYSE_FILTER_GROUPS: readonly FilterGroupId[] = ['where', 'how'];

/** The filter groups each mode offers; the ones not named here offer them all. Dots has one, for the group of life. */
const OFFERED_GROUPS: Partial<Record<MapMode, readonly FilterGroupId[]>> = {
  analyse: ANALYSE_FILTER_GROUPS,
  dots: ['what'],
};

/** Whether Analyse's panel is showing; the phone's bottom button opens it again once it's slid away. */
export const $analysePanelOpen = atom(true);

/** Whether the map has an Analyse cell's details pinned; on phones they fill Analyse's sheet. Set false to close them. */
export const $analyseCellPinned = atom(false);

/** Where the pinned cell was picked, for the phone sheet's subtitle; null with none pinned. */
export const $analyseCellPoint = atom<readonly [lng: number, lat: number] | null>(null);

/** Analyse as it was left: its choices, the filters it keeps, the map's view and whether its panel showed. */
interface LeftAnalyse {
  choices: AnalyseChoices;
  filters: unknown[];
  view: MapView;
  isPanelOpen: boolean;
}

/** Analyse as it was last left this visit, put back on coming back to it; null until it has been left. */
let leftAnalyse: LeftAnalyse | null = null;

/** The filters as they were before Analyse or Dots cleared them, put back on leaving; null in the other modes. */
let filtersSetAside: unknown[] | null = null;

/** The filters Analyse keeps (How less Citizen science only, and Where's accuracy). */
const keptFilters = () => FILTERS.filter(isAnalyseFilter);

/** Analyse as it is now, to come back to. */
function leaveAnalyse(): LeftAnalyse {
  return {
    choices: keepAnalyse(),
    filters: keptFilters().map((filterDef) => filterDef.store.get()),
    view: $mapView.get(),
    isPanelOpen: $analysePanelOpen.get(),
  };
}

/** Puts Analyse back as it was left. */
function returnToAnalyse(left: LeftAnalyse) {
  restoreAnalyse(left.choices);
  keptFilters().forEach((filterDef, index) => filterDef.set(left.filters[index]));
  $mapView.set(left.view);
  $analysePanelOpen.set(left.isPanelOpen);
}

/**
 * Switches mode in one history step. Leaving Explore drops the selected cell and closes its panels,
 * as entering Near me always has; coming back opens Explore's results beside the map, where side panels are, as
 * Near me and Analyse open theirs. (A page that opens in Explore keeps its results closed.) Analyse comes back as it
 * was last left this visit, and leaving it or Dots puts back the filters they cleared.
 */
export function setMapMode(mode: MapMode): void {
  if (mode === $mode.get()) return;
  if ($mode.get() === 'analyse') leftAnalyse = leaveAnalyse();
  if ($nearMode.get()) exitNearMode();
  if (mode !== 'explore') {
    clearHexSelection();
    $panel.set('none');
  }
  if (mode !== 'analyse') resetAnalyse();
  putBackFilters();
  if (mode === 'analyse' || mode === 'dots') setFiltersAside(mode);
  if (mode === 'explore' && window.matchMedia(SIDE_PANEL_QUERY).matches) $panel.set('results');
  $analysePanelOpen.set(true);
  $analyseMode.set(mode === 'analyse');
  $dotsMode.set(mode === 'dots');
  if (mode === 'near') $nearMode.set(true);
  if (mode === 'analyse' && leftAnalyse) returnToAnalyse(leftAnalyse);
}

/**
 * Clears the filters for a mode of its own, keeping them to put back on leaving, and closes a filter flyout it doesn't
 * offer. Dots keeps a one-tap group, as it has dots for those.
 */
function setFiltersAside(mode: 'analyse' | 'dots') {
  filtersSetAside = saveFilters();
  const group = groupOf($taxonKeys.get());
  clearFilters();
  if (mode === 'dots' && group) $taxonKeys.set(group.taxa.map(({ key }) => key));
  const openGroup = $railOpen.get();
  if (openGroup && openGroup !== 'settings' && !OFFERED_GROUPS[mode]?.includes(openGroup)) $railOpen.set(null);
}

/** Puts back the filters a mode set aside on the way in; a page that opened in it has none to put back. */
function putBackFilters() {
  if (filtersSetAside) restoreFilters(filtersSetAside);
  filtersSetAside = null;
}

/** Drops every filter of a link to Dots but a one-tap group, and any panel that isn't a picked dot's. */
function settleDots() {
  const taxonKeys = $taxonKeys.get();
  const kept = groupOf(taxonKeys) ? taxonKeys : [];
  for (const filterDef of FILTERS) filterDef.clear();
  $taxonKeys.set(kept);
  $panel.set($selectedHex.get() ? 'hex' : 'none');
}

/**
 * Tidies the link the map opened with, in place: Near me wins over Analyse, and both over Dots, so the others' keys
 * go; Analyse and Dots drop the filters they don't offer, which would otherwise count on the rail with no way to clear
 * them; and every value the page couldn't take as written is shown as it was read.
 */
export function settleModeLink(): void {
  settleLink(() => {
    if ($nearMode.get() && $analyseMode.get()) {
      $analyseMode.set(false);
      resetAnalyse();
    }
    const mode = $mode.get();
    $dotsMode.set(mode === 'dots');
    if (mode === 'analyse') clearFiltersAnalyseLacks();
    if (mode === 'dots') settleDots();
    // The cell panel with no cell has nothing to show.
    if ($panel.get() === 'hex' && !$selectedHex.get()) $panel.set('none');
  });
}
