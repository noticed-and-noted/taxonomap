/**
 * Spread on the map: the cells Analyse's Spread view loaded, drawn for its year. The map shows them in place of the
 * occurrence hexes while Spread is open with cells loaded.
 */
import { atom, computed } from 'nanostores';
import {
  cellTotals,
  heatCollection,
  SPREAD_GRID_LEVEL,
  spreadCollection,
  totalsBaseline,
  totalsOver,
  yearlyArrivals,
  yearlyHeat,
  yearlyPresence,
  withMinRecords,
  type BaselineCounts,
  type HeatBaseline,
  type SpreadBar,
  type SpreadCells,
  type SpreadSummary,
  type YearlyTotals,
} from '~/lib/analyse/spread';
import type { SpreadBarMeasure } from '~/lib/analyse/effort';
import type { OccurrenceFilter } from '~/lib/gbif';
import type { TileId } from '~/lib/map/occGrid';
import {
  $analyseView,
  $analyseYear,
  $analyseYears,
  $spreadHeat,
  $analyseMeasure,
  $analyseMinRecords,
  $spreadYearOnly,
  yearsIncluded,
} from './analyse';
import { $analyseFilter } from './map-filter';
import { $mode } from './mode';

const EMPTY_COLLECTION: GeoJSON.FeatureCollection = { type: 'FeatureCollection', features: [] };

/**
 * Spread's own cells in the tiles shown so far (see `showSpreadTiles`), for the species being analysed; null until
 * the first load, and once Spread closes.
 */
export const $loadedSpreadCells = atom<SpreadCells | null>(null);

/** Whether Spread draws the map (Analyse's Spread with a species), so the occurrence hexes are neither shown nor loaded. */
export const $spreadDrawsMap = computed(
  [$analyseFilter, $analyseView],
  (filter, view) => filter !== null && view === 'spread',
);

/** Spread's whole-world picture for the species being analysed; null until loaded, and once Spread closes. */
export const $spreadSummary = atom<SpreadSummary | null>(null);

/** The whole-world cells, each counted from the year it reaches Analyse's minimum of records, for the bars. */
export const $spreadSummaryCells = computed([$spreadSummary, $analyseMinRecords], (summary, minRecords) =>
  summary ? withMinRecords(summary.cells, minRecords) : null,
);

/** The tiles the page map shows at Spread's grid level for its zoom (see `spreadLevel`), published as it moves. */
export const $spreadViewTiles = atom<{ level: number; tiles: readonly TileId[] }>({
  level: SPREAD_GRID_LEVEL,
  tiles: [],
});

/** The grid level of Spread's loaded cells, which their colours' bins and Explore's cell follow. */
export const $spreadLevel = atom(SPREAD_GRID_LEVEL);

/** Whether Spread's cells are loading for tiles newly shown. */
export const $spreadTilesLoading = atom(false);

/** The loaded spread, each cell counted from the year it reaches Analyse's minimum of records. */
export const $spreadCells = computed([$loadedSpreadCells, $analyseMinRecords], (cells, minRecords) =>
  cells ? withMinRecords(cells, minRecords) : null,
);

/** Whether Spread is still waiting for its whole-world picture or its cells, as after a new species or range. */
export const $spreadLoading = computed(
  [$spreadTilesLoading, $spreadSummary, $loadedSpreadCells],
  (isLoadingTiles, summary, cells) => isLoadingTiles || !summary || !cells,
);

/** The group's records per cell each year, for the heat map adjusted by group; null until loaded or not needed. */
export const $spreadGroupCounts = atom<BaselineCounts | null>(null);

/** The species' mapped records each year, counted live for the heat map's bars; null until loaded. */
export const $spreadSpeciesTotals = atom<ReadonlyMap<number, number> | null>(null);

/** Records of every species each year, for the adjusted bars and heat map; null until loaded or not needed. */
export const $spreadWorldTotals = atom<ReadonlyMap<number, number> | null>(null);

/**
 * What the heat map divides its records by: null for plain records or no heat map, undefined while the baseline it
 * needs loads.
 */
export const $spreadHeatBaseline = computed(
  [$spreadHeat, $analyseMeasure, $spreadSpeciesTotals, $spreadGroupCounts, $spreadWorldTotals, $spreadLevel],
  (isHeat, adjustment, speciesTotals, groupCounts, worldTotals, level): HeatBaseline | null | undefined => {
    // The first-records map never loads a baseline, so waiting for one would leave its bars loading.
    if (!isHeat || adjustment === 'none') return null;
    if (adjustment === 'species') return speciesTotals ? totalsBaseline('speciesShare', speciesTotals) : undefined;
    // Counts for another level's cells match none of these, so they would draw an empty map until the new ones land.
    if (adjustment === 'group') return groupCounts?.level === level ? groupBaseline(groupCounts) : undefined;
    return worldTotals ? totalsBaseline('rate', worldTotals) : undefined;
  },
);

/** The group's records per cell each year as a baseline, with the whole world's for the bars. */
function groupBaseline({ byYear, totals }: BaselineCounts): HeatBaseline {
  return {
    property: 'share',
    at: (year, id) => byYear.get(year)?.get(id) ?? 0,
    totalAt: (year) => totals.get(year) ?? 0,
  };
}

/**
 * The years Spread steps through: those included, starting at the first year a cell appears. A species' few early
 * records are often scattered one to a cell, so no cell may count for decades; those empty years are left off.
 */
export const $spreadRange = computed(
  [$analyseYears, $spreadSummaryCells],
  (years, cells): readonly [number, number] => {
    const [first, last] = yearsIncluded(years);
    if (!cells?.firstYears.size) return [first, last];
    let earliest = Infinity;
    // A loop, not Math.min(...years): a widespread species has more cells than browsers allow as arguments.
    for (const year of cells.firstYears.values()) earliest = Math.min(earliest, year);
    return [Math.min(Math.max(first, earliest), last), last];
  },
);

/** Spread's year: the one picked, kept inside Spread's years; the last of them when none is picked. */
export const $spreadYear = computed([$analyseYear, $spreadRange], (year, [first, last]) =>
  Math.min(Math.max(year ?? last, first), last),
);

/** Spread's last drawing and its species, held while new cells or a baseline load. */
let lastDrawn: { taxonKey: OccurrenceFilter['taxonKey']; cells: GeoJSON.FeatureCollection } | null = null;

/**
 * The spread cells to draw, or null to draw the occurrence hexes. While a new range, measure or species loads, the
 * species' last drawing stays (nothing, for a new species), so the map never flashes the hexes or goes blank.
 */
export const $spreadMap = computed(
  [
    $mode,
    $analyseView,
    $analyseFilter,
    $spreadCells,
    $spreadYear,
    $spreadHeat,
    $spreadYearOnly,
    $spreadHeatBaseline,
    $analyseMinRecords,
  ],
  (mode, view, filter, cells, year, isHeat, isYearOnly, baseline, minRecords) => {
    if (mode !== 'analyse' || view !== 'spread' || !filter) {
      lastDrawn = null;
      return null;
    }
    const drawn = spreadDrawn({ cells, year, isHeat, isYearOnly, baseline, minRecords });
    const isLoading = drawn === null || drawn === EMPTY_COLLECTION;
    if (!isLoading) {
      lastDrawn = { taxonKey: filter.taxonKey, cells: drawn };
      return drawn;
    }
    return lastDrawn && lastDrawn.taxonKey === filter.taxonKey ? lastDrawn.cells : EMPTY_COLLECTION;
  },
);

/** What decides the cells Spread draws for a year. */
interface SpreadDrawing {
  cells: SpreadCells | null;
  year: number;
  isHeat: boolean;
  isYearOnly: boolean;
  baseline: HeatBaseline | null | undefined;
  minRecords: number;
}

/** The cells Spread draws for a year, or null with none loaded for it. */
function spreadDrawn({ cells, year, isHeat, isYearOnly, baseline, minRecords }: SpreadDrawing) {
  // Another step's cells lack this year's new ones, so drawing them would blink those out until the step's land.
  if (!cells || (cells.stepYear !== undefined && cells.stepYear !== year)) return null;
  if (!isHeat) return spreadCollection(cells, year, isYearOnly);
  // Nothing rather than unadjusted counts while the baseline loads, so the map never shows the wrong measure.
  return baseline === undefined ? EMPTY_COLLECTION : heatCollection(cells, year, isYearOnly, baseline, minRecords);
}

/**
 * Spread's cells for any year, as `$spreadMap` draws the year on the map (a GIF's frames).
 * @returns The cells, or null with none loaded.
 */
export function spreadMapAt(year: number): GeoJSON.FeatureCollection | null {
  return spreadDrawn({
    cells: $spreadCells.get(),
    year,
    isHeat: $spreadHeat.get(),
    isYearOnly: $spreadYearOnly.get(),
    baseline: $spreadHeatBaseline.get(),
    minRecords: $analyseMinRecords.get(),
  });
}

/**
 * Spread's bars, matching the map's settings: cells first recorded each year on those before (or, a year alone,
 * cells recorded that year), or the heat map's records each year, adjusted as the map is. A share of the species'
 * own records is 100% every year, so those bars show its records. The cells are the whole world's (see
 * SpreadSummary), as Spread's own load only where shown. Null while they or a baseline load.
 */
export const $spreadBars = computed(
  [$spreadSummaryCells, $spreadRange, $spreadHeat, $spreadYearOnly, $spreadHeatBaseline, $spreadSpeciesTotals],
  (cells, range, isHeat, isYearOnly, baseline, speciesTotals) => {
    if (!cells) return null;
    // The heat map's bars say how many records there are, so they wait for the live counts.
    if (isHeat && !speciesTotals) return null;
    const totals = speciesTotals ? totalsOver(speciesTotals, cells) : undefined;
    return spreadBarsOf(cells, { range, isHeat, isYearOnly, baseline }, totals);
  },
);

/** The map's Spread settings the bars follow. */
export interface SpreadBarSettings {
  range: readonly [number, number];
  isHeat: boolean;
  isYearOnly: boolean;
  /** Undefined while it loads. */
  baseline: HeatBaseline | null | undefined;
}

/**
 * Spread's bars for some cells (all of them, or those in an area), as `$spreadBars` describes; null while a baseline
 * loads.
 * @param totals The heat map's records each year; the cells' own when left out.
 */
export function spreadBarsOf(
  cells: SpreadCells,
  { range, isHeat, isYearOnly, baseline }: SpreadBarSettings,
  totals: YearlyTotals = cellTotals(cells),
): { measure: SpreadBarMeasure; bars: SpreadBar[] } | null {
  if (baseline === undefined) return null;
  if (!isHeat) return { measure: 'cells', bars: firstRecordBars(cells, range, isYearOnly) };
  const barBaseline = baseline?.property === 'speciesShare' ? null : baseline;
  const measure = barBaseline ? (barBaseline.property === 'rate' ? 'rate' : 'share') : 'records';
  return { measure, bars: yearlyHeat(totals, range, isYearOnly, barBaseline) };
}

/** The first-records bars: new cells on those before each year, or the cells recorded in each year alone. */
function firstRecordBars(cells: SpreadCells, [first, last]: readonly [number, number], isYearOnly: boolean) {
  if (isYearOnly) return yearlyPresence(cells, first, last);
  return yearlyArrivals(cells.firstYears, first, last).map(({ year, added, before }) => ({
    year,
    value: added + before,
    fresh: added,
  }));
}

/** Whether the map shows Spread as a heat map, which the density legend keys. */
export const $spreadHeatShowing = computed([$spreadMap, $spreadHeat], (collection, isHeat) => !!collection && isHeat);
