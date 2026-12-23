/**
 * Which mode the map page is in: Explore (the filters and results), Near me, Analyse or Areas.
 * Near me keeps its own `?near=1` key so old links still work; Analyse adds `?analyse=1` and Areas `?areas=1`.
 */
import { atom, computed } from 'nanostores';
import { SIDE_PANEL_QUERY } from '~/lib/breakpoints';
import { clearOtherTabs, keepAnalyse, resetAnalyse, restoreAnalyse, type AnalyseChoices } from './analyse';
import { $areas, $areasMode, enterAreas, exitAreas } from './areas';
import { $mapView, $panel, $selectedHex, clearHexSelection, type MapView } from './explorer';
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
import { codecs, settleLink, urlAtom } from './url-sync';

export const MAP_MODES = ['explore', 'near', 'analyse', 'areas'] as const;
export type MapMode = (typeof MAP_MODES)[number];

/** Analyse mode on the map page (`?analyse=1`). */
export const $analyseMode = urlAtom(codecs.bool('analyse', { scope: 'map' }));

/** The current mode; if a hand-written link sets several keys, Near me wins, then Analyse. */
export const $mode = computed([$nearMode, $analyseMode, $areasMode], (isNear, isAnalyse, isAreas): MapMode => {
  if (isNear) return 'near';
  if (isAnalyse) return 'analyse';
  return isAreas ? 'areas' : 'explore';
});

/**
 * The filter groups Analyse keeps: How, and Where for its location accuracy alone (FilterGroup hides the rest).
 * They narrow Migration's results through `$analyseKeptFilter`; Spread ignores them (see `$analyseFilter`).
 */
export const ANALYSE_FILTER_GROUPS: readonly FilterGroupId[] = ['where', 'how'];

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

/** The filters as they were before Analyse cleared them, put back on leaving it; null outside Analyse. */
let filtersBeforeAnalyse: unknown[] | null = null;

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
 * was last left this visit, and leaving it puts back the filters it cleared. Areas brings its areas back too, under
 * whatever filters are on.
 */
export function setMapMode(mode: MapMode): void {
  if (mode === $mode.get()) return;
  const isLeavingAnalyse = $mode.get() === 'analyse';
  if (isLeavingAnalyse) leftAnalyse = leaveAnalyse();
  if ($nearMode.get()) exitNearMode();
  if ($areasMode.get()) exitAreas();
  if (mode !== 'explore') {
    clearHexSelection();
    $panel.set('none');
  }
  if (mode === 'analyse') enterAnalyse();
  else resetAnalyse();
  if (isLeavingAnalyse) putBackFiltersBeforeAnalyse();
  if (mode === 'explore' && window.matchMedia(SIDE_PANEL_QUERY).matches) $panel.set('results');
  $analysePanelOpen.set(true);
  $analyseMode.set(mode === 'analyse');
  if (mode === 'near') $nearMode.set(true);
  if (mode === 'areas') enterAreas();
  if (mode === 'analyse' && leftAnalyse) returnToAnalyse(leftAnalyse);
}

/** Analyse starts from no filters, keeping them to put back on leaving, and closes a filter flyout it doesn't offer. */
function enterAnalyse() {
  filtersBeforeAnalyse = saveFilters();
  clearFilters();
  const openGroup = $railOpen.get();
  if (openGroup && openGroup !== 'settings' && !ANALYSE_FILTER_GROUPS.includes(openGroup)) $railOpen.set(null);
}

/** Puts back the filters Analyse cleared on the way in; a page that opened in Analyse has none to put back. */
function putBackFiltersBeforeAnalyse() {
  if (filtersBeforeAnalyse) restoreFilters(filtersBeforeAnalyse);
  filtersBeforeAnalyse = null;
}

/**
 * Tidies the link the map opened with, in place: Near me wins over Analyse, so Analyse's keys go, and areas go from any
 * mode but their own; Analyse drops the choices of the tab that isn't open, and the filters it doesn't offer, which
 * would otherwise count on the rail with no way to clear them; and every value the page couldn't take as written is
 * shown as it was read.
 */
export function settleModeLink(): void {
  settleLink(() => {
    if ($nearMode.get() && $analyseMode.get()) {
      $analyseMode.set(false);
      resetAnalyse();
    }
    if ($mode.get() !== 'areas') {
      $areasMode.set(false);
      $areas.set([]);
    }
    if ($mode.get() === 'analyse') {
      clearFiltersAnalyseLacks();
      clearOtherTabs();
    }
    // The cell panel with no cell has nothing to show.
    if ($panel.get() === 'hex' && !$selectedHex.get()) $panel.set('none');
  });
}
