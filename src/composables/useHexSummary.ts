/**
 * Data for the selected hex (or every record the filters match, with none selected), with no N+1 calls:
 *  1. one facet request: total count, months, how many species there are and the first page of them
 *  2. each "more species": one facet request for the next page
 *  3. names from the baked index, then from the facet itself (GBIF's GraphQL
 *     API names each value; see species/groups.ts)
 *  4. photos, and any names still missing, are looked up by the list as rows
 *     scroll into view
 * Selecting another cell aborts the previous load's remaining requests.
 */
import { useStore } from '@nanostores/vue';
import { computed, ref, shallowRef, watch } from 'vue';
import { loadNameIndex } from '~/lib/data/name-index';
import { MONTHS_IN_YEAR, monthCounts, namedOccurrenceFacets, type OccurrenceFilter } from '~/lib/gbif';
import { rememberCount } from '~/lib/map/cellCounts';
import { topSpecies, type SpeciesRow } from '~/lib/species/groups';
import { $occurrenceFilter, $resultsFilter } from '~/stores/filters';
import { $hexGeometry } from '~/stores/map-messages';
import { useLatestLoad } from './useLatestLoad';

/** Species rows per page of the list. */
export const SPECIES_PAGE = 20;

/** One facet request for a cell: total, months, the species count and the first page of species. */
function fetchCellFacets(areaFilter: OccurrenceFilter, signal: AbortSignal) {
  // The rows are named from the index, so start fetching it alongside.
  void loadNameIndex();
  return namedOccurrenceFacets(areaFilter, ['month', 'speciesKey'], {
    limits: { month: MONTHS_IN_YEAR, speciesKey: SPECIES_PAGE },
    distinct: ['speciesKey'],
    signal,
  });
}

/** The species list of one area, a page at a time. */
function useSpeciesPages() {
  const species = shallowRef<SpeciesRow[]>([]);
  /** The last page came back short, so there are no more to load. */
  const isComplete = ref(false);
  const pages = useLatestLoad();

  /** Show a fresh first page. */
  function start(rows: SpeciesRow[]) {
    pages.cancel();
    species.value = rows;
    isComplete.value = rows.length < SPECIES_PAGE;
  }

  /** Load the page after the rows shown. */
  async function loadNext(areaFilter: OccurrenceFilter) {
    const offset = species.value.length;
    await pages.run(async (signal) => {
      const rows = await topSpecies(areaFilter, { limit: SPECIES_PAGE, offset, signal });
      if (signal.aborted) return;
      species.value = [...species.value, ...rows];
      isComplete.value = rows.length < SPECIES_PAGE;
    });
  }

  return { species, isComplete, isLoadingMore: pages.loading, moreError: pages.error, start, loadNext };
}

/** Everything about the selected hex, or about all results when none is selected; see the file comment. */
export function useHexSummary() {
  const area = useStore($resultsFilter);
  const { loading, error, run, cancel } = useLatestLoad();
  const { species, isComplete, isLoadingMore, moreError, start, loadNext } = useSpeciesPages();
  const count = ref<number | null>(null);
  const speciesTotal = ref<number | null>(null);
  const months = ref<number[]>(Array(MONTHS_IN_YEAR).fill(0));

  async function load() {
    const areaFilter = area.value;
    start([]);
    // Clear the old counts so the panel shows its skeleton, not stale numbers.
    count.value = null;
    speciesTotal.value = null;
    if (!areaFilter) return cancel();
    await run(async (signal) => {
      const result = await fetchCellFacets(areaFilter, signal);
      if (signal.aborted) return;
      count.value = result.count;
      speciesTotal.value = result.distinct?.speciesKey ?? null;
      months.value = monthCounts(result.facets.month);
      // The map's tooltip shows this cell's exact count from now on.
      const cell = $hexGeometry.get();
      if (cell) rememberCount($occurrenceFilter.get(), cell.wkt, result.count);

      const rows = await topSpecies(areaFilter, { known: result.facets.speciesKey, signal });
      if (!signal.aborted) start(rows);
    });
  }

  /** Load the next page of species. */
  async function loadMoreSpecies() {
    const areaFilter = area.value;
    if (!areaFilter || isComplete.value || isLoadingMore.value) return;
    await loadNext(areaFilter);
  }

  watch(
    () => JSON.stringify(area.value),
    () => void load(),
    { immediate: true },
  );

  return {
    loading,
    error,
    count,
    speciesTotal,
    months,
    species,
    hasMoreSpecies: computed(() => !isComplete.value),
    isLoadingMore,
    moreError,
    loadMoreSpecies,
    reload: load,
  };
}
