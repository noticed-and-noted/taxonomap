/**
 * An Analyse map cell's records as the map counts them now, for its pinned tip, and opening those records in Explore:
 * the species, the step's years (and, in Migration, its month) and its sources, with the cell selected and its panel
 * open. Analyse's How and Where filters are Explore's own, so they stay.
 */
import { MIN_YEAR, yearsRange, type DateRange } from '~/lib/dates';
import type { OccurrenceFilter } from '~/lib/gbif';
import {
  $analyseMonth,
  $analyseTaxon,
  $analyseView,
  $analyseYears,
  $spreadYearOnly,
  showAnalyseTab,
  yearsIncluded,
} from './analyse';
import {
  $citizenScience,
  $dateRange,
  $mapView,
  $months,
  $panel,
  $selectedHex,
  $taxonKeys,
  type HexPoint,
} from './explorer';
import { restoreFilters, saveFilters } from './filters';
import { $analyseFilter, $mapFilter } from './map-filter';
import { $hexGeometry, type HexGeometry } from './map-messages';
import { $analysePanelOpen, setMapMode } from './mode';
import { $richnessTakesFocus, pickRichnessGroup, pickRichnessHex, type RichnessPoint } from './richness';
import { $spreadYear } from './spread';

/**
 * The records the Analyse map counts in a cell now: Migration's month, or Spread's year alone or every year up to it.
 * @returns Null outside Analyse or with no species picked.
 */
export function analyseCellFilter(wkt: string): OccurrenceFilter | null {
  const analyse = $analyseFilter.get();
  if (!analyse) return null;
  if ($analyseView.get() === 'migration') return { ...$mapFilter.get(), geometry: wkt };
  const year = $spreadYear.get();
  // Counting up to the year, the map's cells take in every record before it too.
  const firstYear = $spreadYearOnly.get() ? year : MIN_YEAR;
  return { ...analyse, year: [firstYear, year], geometry: wkt };
}

/** A cell's records in every month of Analyse's years, for Migration's sparkline; null outside Analyse. */
export function analyseCellAllMonths(wkt: string): OccurrenceFilter | null {
  const analyse = $analyseFilter.get();
  return analyse && { ...analyse, geometry: wkt };
}

/** The When range for the records the Analyse map draws now. */
function analyseDateRange(): DateRange {
  if ($analyseView.get() === 'migration') return yearsRange(...yearsIncluded($analyseYears.get()));
  const year = $spreadYear.get();
  if ($spreadYearOnly.get()) return yearsRange(year, year);
  return { unit: 'y', from: null, to: `${year}-12-31` };
}

/**
 * Opens Explore on a cell of the Analyse map, showing the records it counts.
 * @param point Where the cell was picked, with the grid level its cell is from, for the URL.
 */
export function exploreAnalyseCell(geometry: HexGeometry, point: HexPoint): void {
  const taxonKey = $analyseTaxon.get();
  if (taxonKey === null) return;
  // Read before switching: leaving Analyse resets its choices.
  const dateRange = analyseDateRange();
  const isMigration = $analyseView.get() === 'migration';
  const months = isMigration ? [$analyseMonth.get()] : [];
  // The cell's records are under Analyse's filters, not the ones leaving Analyse puts back.
  const analyseFilters = saveFilters();
  setMapMode('explore');
  restoreFilters(analyseFilters);
  $taxonKeys.set([taxonKey]);
  $dateRange.set(dateRange);
  $months.set(months);
  // Analyse counts every source, so Explore's Citizen science filter, put back on leaving, would hide some.
  $citizenScience.set(false);
  // Geometry first, so the map doesn't look the cell up again at the point.
  $hexGeometry.set(geometry);
  $selectedHex.set(point);
  $panel.set('hex');
}

/**
 * Opens Analyse's Richness tab on a hexagon, where the map is, and moves the keyboard focus there.
 * @param group The group to map, as `groupRef` names it; null for all life.
 */
export function openRichness(group: string | null, hex: RichnessPoint): void {
  const view = $mapView.get();
  setMapMode('analyse');
  showAnalyseTab('richness');
  pickRichnessGroup(group);
  pickRichnessHex(hex);
  // Coming back to Analyse puts back where its map was.
  $mapView.set(view);
  $analysePanelOpen.set(true);
  $richnessTakesFocus.set(true);
}
