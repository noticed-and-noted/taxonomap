/**
 * What a pinned Analyse cell's tip shows beyond its count, for the step on the map: the cell's country, its records
 * over the months (Migration) or years (Spread) as a sparkline, and its top sources and recorders. One facet request
 * gives the step's lists, and a second the cell's months (Migration) or years (Spread, shared with its hover tip).
 */
import { onScopeDispose, ref, shallowRef } from 'vue';
import { countryName, MONTHS } from '~/lib/format';
import { monthCounts, namedOccurrenceFacets, type NamedFacetCount, type OccurrenceFilter } from '~/lib/gbif';
import { $analyseMonth } from '~/stores/analyse';
import { analyseCellAllMonths, analyseCellFilter } from '~/stores/analyse-explore';
import { $spreadMap, $spreadRange, $spreadYear } from '~/stores/spread';
import { liveSeries, loadLiveSpreadCell } from '~/stores/spread-cell';
import { useLatestLoad } from './useLatestLoad';

/** Rows in the top sources and recorders lists. */
const TOP_ROWS = 3;
/** GBIF's code for records with no known country. */
const UNKNOWN_COUNTRY = 'ZZ';

/** The tip's lists: the datasets the records come from, or the people (or groups) who recorded them. */
export type CellListKind = 'sources' | 'recorders';

/** Which list the tip shows, kept as you pin other cells until the page reloads. */
export const cellListKind = ref<CellListKind>('sources');

/** One row of a top list. */
export interface CellRow {
  name: string;
  count: number;
}

/** A cell's records at each step (months or years), with the step on the map picked out. */
export interface CellSeries {
  /** What the steps are, for the heading and the chart's label. */
  unit: 'month' | 'year';
  values: number[];
  labels: string[];
  selected: number;
}

/** Spread's series for a cell, counted live over the cell. */
async function fetchYearSeries(id: string): Promise<CellSeries | null> {
  const cell = await loadLiveSpreadCell(id);
  if (!cell) return null;
  const range = $spreadRange.get();
  const values = liveSeries(cell);
  const labels = values.map((_value, index) => String(range[0] + index));
  return { unit: 'year', values, labels, selected: $spreadYear.get() - range[0] };
}

/** Migration's series for a cell: its records in each month of Analyse's years. */
async function fetchMonthSeries(filter: OccurrenceFilter, signal: AbortSignal): Promise<CellSeries> {
  const result = await namedOccurrenceFacets(filter, ['month'], { facetLimit: MONTHS.length, signal });
  return {
    unit: 'month',
    values: monthCounts(result.facets.month),
    labels: [...MONTHS],
    selected: $analyseMonth.get() - 1,
  };
}

/** A facet's values as list rows, by dataset title where GBIF gives one. */
const toRows = (counts: NamedFacetCount[]): CellRow[] =>
  counts.map((entry) => ({ name: entry.label ?? entry.name, count: entry.count }));

/** The cell's country, sources and recorders for the step on the map. */
async function fetchStepFacets(filter: OccurrenceFilter, signal: AbortSignal) {
  const result = await namedOccurrenceFacets(filter, ['country', 'datasetKey', 'recordedBy'], {
    facetLimit: TOP_ROWS,
    limits: { country: 1 },
    signal,
  });
  const code = result.facets.country[0]?.name;
  return {
    total: result.count,
    country: code && code !== UNKNOWN_COUNTRY ? countryName(code) : null,
    lists: { sources: toRows(result.facets.datasetKey), recorders: toRows(result.facets.recordedBy) },
  };
}

/**
 * Loads a pinned cell's details as the tip opens, and again for each new step, as the tip stays open through them.
 * @param wkt The cell's geometry.
 * @param id Spread's id for the cell (its geometry in Migration).
 */
export function useAnalyseCell(wkt: string, id: string) {
  const { loading, error, run } = useLatestLoad();
  const country = ref<string | null>(null);
  const total = ref(0);
  const lists = shallowRef<Record<CellListKind, CellRow[]>>({ sources: [], recorders: [] });
  const series = shallowRef<CellSeries | null>(null);

  /** The cell's details for the step on the map; the last step's stay up until they arrive. */
  const load = () =>
    run(async (signal) => {
      const stepFilter = analyseCellFilter(wkt);
      const monthsFilter = analyseCellAllMonths(wkt);
      if (!stepFilter || !monthsFilter) return;
      const [step, steps] = await Promise.all([
        fetchStepFacets(stepFilter, signal),
        $spreadMap.get() ? fetchYearSeries(id) : fetchMonthSeries(monthsFilter, signal),
      ]);
      if (signal.aborted) return;
      country.value = step.country;
      total.value = step.total;
      lists.value = step.lists;
      series.value = steps;
    });

  void load();
  const stopListening = [$analyseMonth, $spreadYear].map((step) => step.listen(() => void load()));
  onScopeDispose(() => stopListening.forEach((stop) => stop()));

  return { loading, error, country, total, lists, series };
}
