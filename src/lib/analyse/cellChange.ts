/**
 * How a map cell's records changed since Analyse's step before (last month in Migration, last year in Spread), for
 * the cell's tip.
 */
import { compact, pluralise } from '~/lib/format';
import type { OccurrenceFilter } from '~/lib/gbif';
import { createHoverCounter, knownCount } from '~/lib/map/cellCounts';
import type { SpreadCells } from './spread';

/** A cell's change in records since the step before (`since`, as a label); `delta` is null while it loads. */
export interface CellChange {
  delta: number | null;
  since: string;
}

/** The change in words, for screen readers and the tip's title: "Up 12 records since Feb". */
export function changeLabel(delta: number, since: string): string {
  if (delta === 0) return `No change since ${since}`;
  const size = Math.abs(delta);
  return `${delta > 0 ? 'Up' : 'Down'} ${compact(size)} ${pluralise(size, 'record')} since ${since}`;
}

/**
 * A Spread cell's change on the year before: the records it gained in the year when counting up to it, or this year's
 * against last year's when counting each year alone.
 * @returns Null counting each year alone when the year before wasn't loaded (the range's first year).
 */
export function spreadCellChange(cells: SpreadCells, id: string, year: number, isYearOnly: boolean): number | null {
  const inYear = cells.countsByYear.get(year)?.get(id) ?? 0;
  if (!isYearOnly) return inYear;
  const yearBefore = cells.countsByYear.get(year - 1);
  return yearBefore ? inYear - (yearBefore.get(id) ?? 0) : null;
}

/** A Migration cell's change on the month before, once both months' exact counts are known; null until then. */
export function knownChange(filter: OccurrenceFilter, previous: OccurrenceFilter, wkt: string): number | null {
  const now = knownCount(filter, wkt);
  const before = knownCount(previous, wkt);
  return now === undefined || before === undefined ? null : now - before;
}

/**
 * Both months' exact counts for the hovered Migration cell, fetched once the pointer rests on it, as the tip's own
 * count is; `onCount` hears as each arrives, for the cell still hovered.
 */
export function createChangeCounter(onCount: (wkt: string) => void) {
  const current = createHoverCounter((wkt) => onCount(wkt));
  const previous = createHoverCounter((wkt) => onCount(wkt));
  return {
    /** The pointer is on this cell. */
    hover(filter: OccurrenceFilter, previousFilter: OccurrenceFilter, wkt: string) {
      current.hover(filter, wkt);
      previous.hover(previousFilter, wkt);
    },
    cancel() {
      current.cancel();
      previous.cancel();
    },
  };
}
