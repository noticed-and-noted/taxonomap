/**
 * What a pinned Analyse cell's tip shows beyond its count, for the step on the map: the cell's country, its records
 * over the months (Migration) or years (Spread) as a sparkline, and its top sources and recorders. Spread's sparkline
 * comes from the cells it already loaded; the rest is one facet request, and in Migration a second for the months.
 */
import { ref, shallowRef } from 'vue';
import { countryName, MONTHS } from '~/lib/format';
import { monthCounts, namedOccurrenceFacets, type NamedFacetCount, type OccurrenceFilter } from '~/lib/gbif';
import { cellSeries } from '~/lib/analyse/spread';
import { $analyseMonth, $spreadYearOnly } from '~/stores/analyse';
import { analyseCellAllMonths, analyseCellFilter } from '~/stores/analyse-explore';
import { $spreadCells, $spreadMap, $spreadRange, $spreadYear } from '~/stores/spread';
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

/** Spread's series for a cell, from the cells it loaded; null in Migration. */
function spreadSeries(id: string): CellSeries | null {
  const cells = $spreadCells.get();
  if (!$spreadMap.get() || !cells) return null;
  const range = $spreadRange.get();
  const values = cellSeries(cells, id, range, $spreadYearOnly.get());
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
 * Loads a pinned cell's details once, as the tip opens; the tip closes before the step or filters change.
 * @param wkt The cell's geometry.
 * @param id Spread's id for the cell (its geometry in Migration).
 */
export function useAnalyseCell(wkt: string, id: string) {
  const { loading, error, run } = useLatestLoad();
  const country = ref<string | null>(null);
  const total = ref(0);
  const lists = shallowRef<Record<CellListKind, CellRow[]>>({ sources: [], recorders: [] });
  const series = shallowRef<CellSeries | null>(spreadSeries(id));

  void run(async (signal) => {
    const stepFilter = analyseCellFilter(wkt);
    const monthsFilter = series.value ? null : analyseCellAllMonths(wkt);
    if (!stepFilter) return;
    const [step, months] = await Promise.all([
      fetchStepFacets(stepFilter, signal),
      monthsFilter && fetchMonthSeries(monthsFilter, signal),
    ]);
    if (signal.aborted) return;
    country.value = step.country;
    total.value = step.total;
    lists.value = step.lists;
    if (months) series.value = months;
  });

  return { loading, error, country, total, lists, series };
}
