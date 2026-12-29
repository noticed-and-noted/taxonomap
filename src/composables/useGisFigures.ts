/** Everything GIS mode's panel shows of what it is on, loaded as the selection, the layers and the open tab ask for it. */
import { useStore } from '@nanostores/vue';
import { computed, watch } from 'vue';
import { findGaps } from '~/lib/gis/coverage';
import { loadTotals, loadYearComparison } from '~/lib/gis/figures';
import { loadCoverage, mainGroups, type Coverage, type CoverageRequest } from '~/lib/gis/loadCoverage';
import type { SpeciesList } from '~/lib/gis/speciesLists';
import { $comparedYear, $gisTab, $isTableOpen, $listedGaps, $ratedGroup, $speciesList, $tableTab } from '~/stores/gis';
import { $countedHexes, $selection, $selectionFilter } from '~/stores/gis-selection';
import { useSettledLoad } from './useSettledLoad';
import { useSpeciesLists } from './useSpeciesLists';

/** How long the map's view must hold still, in ms, before its figures load. */
const VIEW_SETTLE = 700;
const MOST_GAPS = 5;
/** The lists the overview counts. */
const COUNTED_LISTS: readonly SpeciesList[] = ['gone', 'new', 'threatened'];

/** The rated group's ratings and the main groups' beside it. */
async function loadGroups(request: CoverageRequest): Promise<Coverage> {
  const groups = new Set([...request.groups, ...(await mainGroups())]);
  return loadCoverage({ ...request, groups: [...groups] });
}

/**
 * @returns The selection's `filter`, its `totals`, year `comparison`, `coverage`, the `rated` group's part of that, its
 *   `gaps` (null when there are none to look for) and its `species` lists. The first three are loads, with what went
 *   wrong and `retry`.
 */
export function useGisFigures() {
  const selection = useStore($selection);
  const filter = useStore($selectionFilter);
  const counted = useStore($countedHexes);
  const ratedGroup = useStore($ratedGroup);
  const year = useStore($comparedYear);
  const tab = useStore($gisTab);
  const isTableOpen = useStore($isTableOpen);
  const tableTab = useStore($tableTab);
  const speciesList = useStore($speciesList);

  const settle = () => (selection.value.kind === 'view' ? VIEW_SETTLE : 0);
  const totals = useSettledLoad({ input: () => filter.value, load: loadTotals, settle });
  const comparison = useSettledLoad({
    input: () => filter.value && { filter: filter.value, year: year.value },
    load: (wanted, signal) => loadYearComparison(wanted.filter, wanted.year, signal),
    settle,
  });
  const coverage = useSettledLoad({
    input: () =>
      counted.value &&
      selection.value.kind !== 'line' && {
        level: counted.value.level,
        hexes: counted.value.hexes,
        isSkippingSea: selection.value.kind === 'view',
        groups: [ratedGroup.value],
      },
    load: loadGroups,
    settle,
  });

  const rated = computed(() => coverage.value.value?.groups.find(({ reference }) => reference === ratedGroup.value));
  const gaps = computed(() => {
    const loaded = coverage.value.value;
    if (!loaded || !rated.value || loaded.hexes.length < 2) return null;
    return findGaps(loaded.hexes, rated.value.ratings, loaded.landOf, MOST_GAPS);
  });
  watch(gaps, (found) => $listedGaps.set((found ?? []).map(({ hex }) => hex)), { immediate: true });

  /** The species lists showing. */
  function shownLists(): readonly SpeciesList[] {
    if (isTableOpen.value) return tableTab.value === 'species' ? [speciesList.value] : [];
    if (tab.value === 'overview') return COUNTED_LISTS;
    return tab.value === 'species' ? [speciesList.value] : [];
  }
  const species = useSpeciesLists({
    filter: () => filter.value,
    speciesCount: () => totals.value.value?.species,
    shown: shownLists,
  });

  return { filter, totals, comparison, coverage, rated, gaps, species };
}
