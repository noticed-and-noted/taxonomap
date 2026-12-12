/**
 * The Stats tab's figures for the selected cell. Three loads, each superseding its own last run:
 *   cell        → one GraphQL query (cellStats): records, species, recorders, classes, years, bases
 *   neighbours  → after it, one query of the six cells around it (neighbourStats), for "richer than"
 *                 and under-recorded species
 *   not seen    → after it, and again when the span changes: species recorded lately (speciesKeys),
 *                 then the last year of the best recorded of the rest (lastRecordYears)
 * The species lists then fetch names and photos (speciesRows). The tab mounts only while shown, so nothing
 * loads before it is opened, and GraphQL answers are cached for reopening it.
 */
import { useStore } from '@nanostores/vue';
import { ref, shallowRef, watch } from 'vue';
import {
  cellStats,
  lastRecordYears,
  neighbourStats,
  polygonToWkt,
  speciesKeys,
  type CellStats,
  type OccurrenceFilter,
} from '~/lib/gbif';
import { hexNeighbours } from '~/lib/map/hexNeighbours';
import { namedClasses, type SpeciesRow } from '~/lib/species/groups';
import { classBlocks, plainClassName, type ClassBlock } from '~/lib/stats/classBlocks';
import { richerThan, underRecorded } from '~/lib/stats/neighbourhood';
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

/** How this cell's species compare with its neighbours'. */
export interface RicherThan {
  count: number;
  of: number;
}

/** The cell's class blocks, named from the tree snapshot. */
async function namedBlocks(stats: CellStats, speciesCount: number): Promise<ClassBlock[]> {
  const named = await namedClasses(stats.classes.map(({ key, records }) => ({ name: String(key), count: records })));
  const classes = stats.classes.map(({ key, species }, index) => ({
    label: plainClassName(key) ?? named[index]!.common ?? named[index]!.name,
    species,
  }));
  return classBlocks(classes, speciesCount);
}

/** Filters for the cells around the selected one, under the same filters as it. */
function neighbourFilters(): OccurrenceFilter[] {
  const ring = $hexGeometry.get()?.ring ?? [];
  const filter = $occurrenceFilter.get();
  return hexNeighbours(ring).map((neighbour) => ({ ...filter, geometry: polygonToWkt(neighbour) }));
}

/** Species common around the cell but rare in it, named, with their expected records. */
async function fetchUnderRecorded(stats: CellStats, signal: AbortSignal) {
  const neighbours = await neighbourStats(neighbourFilters(), { signal });
  const cell = {
    classRecords: new Map(stats.classes.map(({ key, records }) => [key, records])),
    speciesRecords: new Map(stats.species.map(({ key, records }) => [key, records])),
  };
  const missed = underRecorded(cell, neighbours);
  const rows = await speciesRows(
    missed.map(({ key, here }) => ({ key, records: here })),
    signal,
  );
  const compared = neighbours.filter((neighbour) => neighbour.records > 0);
  return {
    // GBIF's estimate on both sides, as the neighbours' species are counted the same way.
    richer: compared.length
      ? { count: richerThan(stats.speciesCount ?? stats.species.length, compared), of: compared.length }
      : null,
    rows: rows.map((row, index): UnderRecordedRow => ({ ...row, expected: missed[index]!.expected })),
  };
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

/** The comparison with the cells around the selected one. */
function useNeighbourComparison() {
  const { loading, run, cancel } = useLatestLoad();
  const richer = shallowRef<RicherThan | null>(null);
  const rows = shallowRef<UnderRecordedRow[]>([]);

  /** Compares a cell with its neighbours, or forgets the last comparison (null). */
  function compare(cell: CellStats | null) {
    richer.value = null;
    rows.value = [];
    if (!cell) return cancel();
    void run(async (signal) => {
      const found = await fetchUnderRecorded(cell, signal);
      if (signal.aborted) return;
      richer.value = found.richer;
      rows.value = found.rows;
    });
  }

  return { loading, richer, rows, compare };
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
  const notSeen = useNotSeen();
  const summary = shallowRef<CellSummary | null>(null);
  const blocks = shallowRef<ClassBlock[]>([]);

  /** Loads the cell's figures, then its neighbours' and the species not seen lately. */
  function load() {
    const areaFilter = area.value;
    summary.value = null;
    blocks.value = [];
    neighbours.compare(null);
    notSeen.find(null);
    if (!areaFilter) return;
    void run(async (signal) => {
      const cell = await cellStats(areaFilter, { signal });
      if (signal.aborted) return;
      summary.value = summariseCell(cell, new Date().getFullYear());
      neighbours.compare(cell);
      notSeen.find({ area: areaFilter, cell });
      const named = await namedBlocks(cell, summary.value.speciesCount);
      if (!signal.aborted) blocks.value = named;
    });
  }

  watch(() => JSON.stringify(area.value), load, { immediate: true });

  return {
    loading,
    error,
    summary,
    blocks,
    richer: neighbours.richer,
    neighboursLoading: neighbours.loading,
    underRecorded: neighbours.rows,
    span: notSeen.span,
    notSeenLoading: notSeen.loading,
    notSeen: notSeen.rows,
    reload: load,
  };
}
