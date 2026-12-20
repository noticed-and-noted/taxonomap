/**
 * Data for the selected hex (or every record the filters match, with none selected), with no N+1 calls:
 *  1. one facet request: total count, the classes (groups), how many species there are and the first
 *     page of them
 *  2. each "more species", or a group picked: one facet request for that page of species
 *  3. names from the baked index, then from the facet itself (GBIF's GraphQL
 *     API names each value; see species/groups.ts)
 *  4. photos, and any names still missing, are looked up by the list as rows
 *     scroll into view
 * Selecting another cell aborts the previous load's remaining requests.
 */
import { useStore } from '@nanostores/vue';
import { computed, ref, shallowRef, watch, type Ref } from 'vue';
import { loadNameIndex } from '~/lib/data/name-index';
import { namedOccurrenceFacets, searchOccurrencesByDate, type Occurrence, type OccurrenceFilter } from '~/lib/gbif';
import { yearTrend, type YearTrend } from '~/lib/yearTrend';
import { rememberCount } from '~/lib/map/cellCounts';
import { namedClasses, topSpecies, type ClassGroup, type SpeciesRow } from '~/lib/species/groups';
import { $occurrenceFilter, $resultsFilter } from '~/stores/filters';
import { $hexGeometry } from '~/stores/map-messages';
import { useLatestLoad } from './useLatestLoad';

/** Species rows per page of the list. */
export const SPECIES_PAGE = 20;
/** The most groups the filter offers; a cell rarely holds more. */
const CLASS_LIMIT = 50;

/** One facet request for a cell: total, the classes, the species count and the first page of species. */
function fetchCellFacets(areaFilter: OccurrenceFilter, signal: AbortSignal) {
  // The rows are named from the index, so start fetching it alongside.
  void loadNameIndex();
  return namedOccurrenceFacets(areaFilter, ['classKey', 'speciesKey'], {
    limits: { classKey: CLASS_LIMIT, speciesKey: SPECIES_PAGE },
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

  /** Load the page after the rows shown, or with `fromStart` the first page afresh. */
  async function loadNext(areaFilter: OccurrenceFilter, fromStart = false) {
    if (fromStart) species.value = [];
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

/**
 * The area's classes, and the one the species list narrows to (null for all), which the records tab reads too.
 * @param area The listed area.
 * @param isAreaLoading While the area loads, a group cleared needs no load of its own: its first page is coming.
 * @param listFromStart Lists the species of a filter afresh.
 */
function useClassGroups(
  area: Readonly<Ref<OccurrenceFilter | null>>,
  isAreaLoading: Readonly<Ref<boolean>>,
  listFromStart: (filter: OccurrenceFilter) => void,
) {
  const classes = shallowRef<ClassGroup[]>([]);
  const group = ref<number | null>(null);
  const speciesArea = computed(() =>
    area.value && group.value !== null ? { ...area.value, classKey: group.value } : area.value,
  );

  // Registered before the summary's own area watch, so another area clears these before it loads.
  watch(
    () => JSON.stringify(area.value),
    () => {
      group.value = null;
      classes.value = [];
    },
  );
  watch(group, () => {
    if (speciesArea.value && !isAreaLoading.value) listFromStart(speciesArea.value);
  });

  return { classes, group, speciesArea };
}

/** The newest record of an area, and how its year compares with the one before. */
export interface RecentActivity {
  newest: Occurrence | null;
  trend: YearTrend | null;
}

/** The newest record of an area, by event date; null when it has none. */
async function newestRecord(areaFilter: OccurrenceFilter, signal: AbortSignal): Promise<Occurrence | null> {
  const { results } = await searchOccurrencesByDate(areaFilter, { order: 'DESC', limit: 1, offset: 0 }, signal);
  return results[0] ?? null;
}

/**
 * The area's newest record and year-on-year trend.
 * Never throws: a missing stat is better than an error over the counts, which load on their own.
 */
export async function recentActivity(areaFilter: OccurrenceFilter, signal: AbortSignal): Promise<RecentActivity> {
  const missing = () => null;
  const [newest, trend] = await Promise.all([
    newestRecord(areaFilter, signal).catch(missing),
    yearTrend(areaFilter, signal).catch(missing),
  ]);
  return { newest, trend };
}

/** The area's record and species totals, from the cell's facet request, and how recent it is, from their own. */
function useAreaTotals() {
  const count = ref<number | null>(null);
  const speciesTotal = ref<number | null>(null);
  /** The newest record and the year's trend: undefined while they load. */
  const recent = ref<RecentActivity>();

  /** Clears the old counts, so the panel shows its skeleton, not stale numbers. */
  function clear() {
    count.value = null;
    speciesTotal.value = null;
    recent.value = undefined;
  }

  /** Looks up how recent the area is without holding the counts back; a cell picked since drops the answer. */
  function loadRecent(areaFilter: OccurrenceFilter, signal: AbortSignal) {
    void recentActivity(areaFilter, signal).then((found) => {
      if (!signal.aborted) recent.value = found;
    });
  }

  /** Shows a facet request's totals, and starts on how recent it is; the map's tooltip shows this cell's exact count from then on. */
  function show(
    result: Awaited<ReturnType<typeof fetchCellFacets>>,
    areaFilter: OccurrenceFilter,
    signal: AbortSignal,
  ) {
    count.value = result.count;
    speciesTotal.value = result.distinct?.speciesKey ?? null;
    loadRecent(areaFilter, signal);
    const cell = $hexGeometry.get();
    if (cell) rememberCount($occurrenceFilter.get(), cell.wkt, result.count);
  }

  return { count, speciesTotal, recent, clear, show };
}

/**
 * Everything about the selected hex, or about all results when none is selected; see the file comment.
 * @param area Another area to summarise instead, such as Near me's circle.
 */
export function useHexSummary(area: Readonly<Ref<OccurrenceFilter | null>> = useStore($resultsFilter)) {
  const { loading, error, run, cancel } = useLatestLoad();
  const { species, isComplete, isLoadingMore, moreError, start, loadNext } = useSpeciesPages();
  const totals = useAreaTotals();
  const { classes, group, speciesArea } = useClassGroups(area, loading, (filter) => void loadNext(filter, true));

  async function load() {
    const areaFilter = area.value;
    start([]);
    totals.clear();
    if (!areaFilter) return cancel();
    await run(async (signal) => {
      const result = await fetchCellFacets(areaFilter, signal);
      if (signal.aborted) return;
      totals.show(result, areaFilter, signal);
      const [rows, groups] = await Promise.all([
        topSpecies(areaFilter, { known: result.facets.speciesKey, signal }),
        namedClasses(result.facets.classKey),
      ]);
      if (signal.aborted) return;
      start(rows);
      classes.value = groups;
    });
  }

  /** Load the next page of species. */
  async function loadMoreSpecies() {
    const areaFilter = speciesArea.value;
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
    count: totals.count,
    speciesTotal: totals.speciesTotal,
    recent: totals.recent,
    classes,
    group,
    species,
    hasMoreSpecies: computed(() => !isComplete.value),
    isLoadingMore,
    moreError,
    loadMoreSpecies,
    reload: load,
  };
}
