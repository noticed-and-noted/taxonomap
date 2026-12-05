/**
 * The share image's timeline bars, counted in the area it shows rather than the whole world: Spread's from the cells
 * already loaded, Migration's from GBIF's month counts in that area (one request, and one more for a measure with a
 * baseline).
 */
import { atom } from 'nanostores';
import { baselineFilter, monthValues, recordsByMonth } from '~/lib/analyse/months';
import { baselineWithin, cellsWithin } from '~/lib/analyse/spreadWithin';
import type { Bbox } from '~/lib/map/taxonView';
import type { TimelineBar } from '~/lib/share/compose';
import { boundsWkt } from '~/lib/share/topSpecies';
import { $analyseGroup, $analyseView, $spreadHeat, $spreadYearOnly } from './analyse';
import { $analyseFilter } from './map-filter';
import { $migrationMonths, type MigrationMonths } from './migration';
import { $spreadCells, $spreadHeatBaseline, $spreadRange, spreadBarsOf } from './spread';

/** The bars for the area the share image shows; null until they are counted. */
export const $shareBars = atom<TimelineBar[] | null>(null);

/** Migration's months as bars under their measure. */
function monthBars(months: MigrationMonths): TimelineBar[] {
  return monthValues(months.measure, months.species, months.baseline).map((value) => ({ value, fresh: 0 }));
}

/** Spread's bars for the cells in `bounds` (or every cell), under the map's settings; null while they load. */
function spreadBarsIn(bounds: Bbox | undefined): TimelineBar[] | null {
  const cells = $spreadCells.get();
  if (!cells) return null;
  const shown = bounds ? cellsWithin(cells, bounds) : cells;
  const baseline = baselineWithin($spreadHeatBaseline.get(), shown.hexes.keys());
  const settings = {
    range: $spreadRange.get(),
    isHeat: $spreadHeat.get(),
    isYearOnly: $spreadYearOnly.get(),
    baseline,
  };
  const result = spreadBarsOf(shown, settings);
  return result && result.bars.map(({ value, fresh }) => ({ value, fresh }));
}

/** Migration's month bars for the records in `bounds` (or everywhere, as already loaded); null while they load. */
async function monthBarsIn(bounds: Bbox | undefined, signal: AbortSignal): Promise<TimelineBar[] | null> {
  const months = $migrationMonths.get();
  const filter = $analyseFilter.get();
  if (!months || !filter) return null;
  if (!bounds) return monthBars(months);
  const geometry = boundsWkt(bounds);
  const baseline = months.baseline && baselineFilter(months.measure, filter, $analyseGroup.get()?.key ?? null);
  const [species, baselineCounts] = await Promise.all([
    recordsByMonth({ ...filter, geometry }, signal),
    baseline ? recordsByMonth({ ...baseline, geometry }, signal) : null,
  ]);
  return monthBars({ measure: months.measure, species, baseline: baselineCounts });
}

/**
 * Counts the timeline's bars in `bounds` into `$shareBars`.
 * @param bounds The area the image shows; undefined for the whole world.
 * @throws When cancelled, or GBIF can't send Migration's counts.
 */
export async function loadShareBars(bounds: Bbox | undefined, signal: AbortSignal): Promise<void> {
  const bars = $analyseView.get() === 'spread' ? spreadBarsIn(bounds) : await monthBarsIn(bounds, signal);
  signal.throwIfAborted();
  $shareBars.set(bars);
}
