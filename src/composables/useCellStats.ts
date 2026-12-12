/**
 * The Stats tab's figures for the selected cell. Three loads, each superseding its own last run:
 *   cell        → one GraphQL query (cellStats): records, species, recorders, classes, years, bases
 *   yardstick   → beside it, the species counts of the rings of cells around it (cellSpeciesCounts), more
 *                 rings for smaller cells, a few cells per request
 *   neighbours  → after it, one query of the six cells around it (neighbourStats), for under-recorded species
 *   not seen    → after it, and again when the span changes: species recorded lately (speciesKeys),
 *                 then the last year of the best recorded of the rest (lastRecordYears)
 * The species lists then fetch names and photos (speciesRows). The tab mounts only while shown, so nothing
 * loads before it is opened, and GraphQL answers are cached for reopening it.
 */
import { useStore } from '@nanostores/vue';
import { ref, shallowRef, watch } from 'vue';
import {
  cellSpeciesCounts,
  cellStats,
  lastRecordYears,
  neighbourStats,
  polygonToWkt,
  speciesKeys,
  type CellStats,
  type OccurrenceFilter,
} from '~/lib/gbif';
import { hexHeightKm, hexNeighbours, hexRings } from '~/lib/map/hexNeighbours';
import type { LngLat } from '~/lib/map/occGrid';
import { namedClasses, type SpeciesRow } from '~/lib/species/groups';
import { classBlocks, plainClassName, type ClassBlock } from '~/lib/stats/classBlocks';
import { recordingByGroup, type GroupRecording } from '~/lib/stats/groups';
import { neighbourBenchmark, underRecorded, type Neighbour, type NeighbourBenchmark } from '~/lib/stats/neighbourhood';
import {
  DEFAULT_NOT_SEEN_SPAN,
  longestGaps,
  notSeenCandidates,
  sinceYear,
  type NotSeenSpan,
} from '~/lib/stats/notSeen';
import { speciesRows } from '~/lib/stats/speciesRows';
import { summariseCell, type CellSummary } from '~/lib/stats/summary';
import { $occurrenceFilter, $resultsFilter } from '~/stores/filters';
import { $hexGeometry } from '~/stores/map-messages';
import { useLatestLoad } from './useLatestLoad';

/** A species row with the records its neighbours suggest this cell should have. */
export type UnderRecordedRow = SpeciesRow & { expected: number };
/** A species row with the last year it was recorded here. */
export type NotSeenRow = SpeciesRow & { lastYear: number };

/** Each of the cell's classes' plain names where they have one, else their names from the tree snapshot or GBIF. */
async function classLabels(stats: CellStats): Promise<Map<number, string>> {
  const named = await namedClasses(stats.classes.map(({ key, records }) => ({ name: String(key), count: records })));
  return new Map(
    stats.classes.map(({ key }, index) => [key, plainClassName(key) ?? named[index]!.common ?? named[index]!.name]),
  );
}

/** The cell's class blocks, one for each of the classes with the most species. */
function blocksOf(stats: CellStats, labels: ReadonlyMap<number, string>, speciesCount: number): ClassBlock[] {
  return classBlocks(
    stats.classes.map(({ key, species }) => ({ label: labels.get(key)!, species })),
    speciesCount,
  );
}

/** Rings of neighbours to span about this width, so small cells are judged against more of them. */
const NEIGHBOURHOOD_KM = 30;
/** At most three rings: 36 cells, about as long to count as the cell's own query takes. */
const MAX_RINGS = 3;

/** A neighbouring cell's search: the selected cell's filters over the neighbour's outline. */
function cellFilter(cell: readonly LngLat[]): OccurrenceFilter {
  return { ...$occurrenceFilter.get(), geometry: polygonToWkt(cell) };
}

/** Filters for the six cells around the selected one, compared with it species by species. */
function neighbourFilters(): OccurrenceFilter[] {
  return hexNeighbours($hexGeometry.get()?.ring ?? []).map(cellFilter);
}

/** Filters for the rings of cells whose species counts make the yardstick: more rings as the cell gets smaller. */
function yardstickFilters(): OccurrenceFilter[] {
  const ring = $hexGeometry.get()?.ring ?? [];
  const rings = Math.min(Math.max(Math.ceil((NEIGHBOURHOOD_KM / hexHeightKm(ring) - 1) / 2), 1), MAX_RINGS);
  return hexRings(ring, rings).map(cellFilter);
}

/** Species common around the cell but rare in it, named, with their expected records. */
async function underRecordedRows(stats: CellStats, neighbours: readonly Neighbour[], signal: AbortSignal) {
  const cell = {
    classRecords: new Map(stats.classes.map(({ key, records }) => [key, records])),
    speciesRecords: new Map(stats.species.map(({ key, records }) => [key, records])),
  };
  const missed = underRecorded(cell, neighbours);
  const rows = await speciesRows(
    missed.map(({ key, here }) => ({ key, records: here })),
    signal,
  );
  return rows.map((row, index): UnderRecordedRow => ({ ...row, expected: missed[index]!.expected }));
}

/** Species recorded in the cell but not in the span's years, longest gap first, named. */
async function fetchNotSeen(area: OccurrenceFilter, stats: CellStats, span: NotSeenSpan, signal: AbortSignal) {
  const thisYear = new Date().getFullYear();
  const recent = await speciesKeys({ ...area, year: [sinceYear(span, thisYear), thisYear] }, { signal });
  const candidates = notSeenCandidates(stats.species, recent);
  const years = await lastRecordYears(
    area,
    candidates.map(({ key }) => key),
    { signal },
  );
  const gaps = longestGaps(candidates.map((species) => ({ ...species, lastYear: years.get(species.key) ?? null })));
  const rows = await speciesRows(gaps, signal);
  return rows.map((row, index): NotSeenRow => ({ ...row, lastYear: gaps[index]!.lastYear }));
}

/**
 * The species counts of the cells around the selected one, as a yardstick. It needs only their outlines and light
 * counts, so it loads beside the cell's own query rather than after it, or the heavier comparison.
 */
function useNeighbourBenchmark() {
  const { loading, run, cancel } = useLatestLoad();
  const benchmark = shallowRef<NeighbourBenchmark | null>(null);

  /** Measures the cells around the selected cell, or forgets the last measure (false). */
  function measure(hasCell: boolean) {
    benchmark.value = null;
    if (!hasCell) return cancel();
    void run(async (signal) => {
      const counts = await cellSpeciesCounts(yardstickFilters(), { signal });
      if (!signal.aborted) benchmark.value = neighbourBenchmark(counts);
    });
  }

  return { loading, benchmark, measure };
}

/** The comparison with the cells around the selected one. */
function useNeighbourComparison() {
  const { loading, run, cancel } = useLatestLoad();
  const rows = shallowRef<UnderRecordedRow[]>([]);

  /** Compares a cell with its neighbours, or forgets the last comparison (null). */
  function compare(cell: CellStats | null) {
    rows.value = [];
    if (!cell) return cancel();
    void run(async (signal) => {
      const neighbours = await neighbourStats(neighbourFilters(), { signal });
      if (signal.aborted) return;
      const found = await underRecordedRows(cell, neighbours, signal);
      if (!signal.aborted) rows.value = found;
    });
  }

  return { loading, rows, compare };
}

/** The species not seen lately in the selected cell, for the span picked. */
function useNotSeen() {
  const { loading, run, cancel } = useLatestLoad();
  const rows = shallowRef<NotSeenRow[]>([]);
  const span = ref<NotSeenSpan>(DEFAULT_NOT_SEEN_SPAN);
  let shownFor: { area: OccurrenceFilter; cell: CellStats } | null = null;

  /** Finds a cell's species not seen in the span, or forgets the last cell's (null). */
  function find(cell: { area: OccurrenceFilter; cell: CellStats } | null) {
    shownFor = cell;
    rows.value = [];
    if (!cell) return cancel();
    void run(async (signal) => {
      const found = await fetchNotSeen(cell.area, cell.cell, span.value, signal);
      if (!signal.aborted) rows.value = found;
    });
  }

  watch(span, () => find(shownFor));

  return { loading, rows, span, find };
}

/** The Stats tab's figures for the selected cell; see the file comment. */
export function useCellStats() {
  const area = useStore($resultsFilter);
  const { loading, error, run } = useLatestLoad();
  const neighbours = useNeighbourComparison();
  const yardstick = useNeighbourBenchmark();
  const notSeen = useNotSeen();
  const summary = shallowRef<CellSummary | null>(null);
  const blocks = shallowRef<ClassBlock[]>([]);
  const groups = shallowRef<GroupRecording[]>([]);

  /** Loads the cell's figures, then its neighbours' and the species not seen lately. */
  function load() {
    const areaFilter = area.value;
    summary.value = null;
    blocks.value = [];
    groups.value = [];
    neighbours.compare(null);
    notSeen.find(null);
    yardstick.measure(!!areaFilter);
    if (!areaFilter) return;
    void run(async (signal) => {
      const cell = await cellStats(areaFilter, { signal });
      if (signal.aborted) return;
      summary.value = summariseCell(cell, new Date().getFullYear());
      neighbours.compare(cell);
      notSeen.find({ area: areaFilter, cell });
      const labels = await classLabels(cell);
      if (signal.aborted) return;
      blocks.value = blocksOf(cell, labels, summary.value.speciesCount);
      groups.value = recordingByGroup(cell.classes, labels);
    });
  }

  watch(() => JSON.stringify(area.value), load, { immediate: true });

  return {
    loading,
    error,
    summary,
    blocks,
    groups,
    neighboursLoading: neighbours.loading,
    underRecorded: neighbours.rows,
    neighbourBenchmark: yardstick.benchmark,
    benchmarkLoading: yardstick.loading,
    span: notSeen.span,
    notSeenLoading: notSeen.loading,
    notSeen: notSeen.rows,
    reload: load,
  };
}
