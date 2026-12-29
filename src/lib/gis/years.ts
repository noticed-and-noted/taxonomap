/** The years GIS mode charts and compares. */

/** How many years make a usual one. */
export const USUAL_YEARS = 5;
/** The first year of the records by year chart. */
export const FIRST_CHART_YEAR = 2006;
/** The first year with five of the chart's before it. */
export const FIRST_COMPARED_YEAR = FIRST_CHART_YEAR + USUAL_YEARS;
/** Species recorded before this and not since are "not recorded since", and those first recorded from it on are new. */
export const SINCE_YEAR = 2016;

/** The years of the records by year chart, up to this one. */
export function chartYears(now = new Date()): number[] {
  return Array.from({ length: now.getFullYear() - FIRST_CHART_YEAR + 1 }, (_unused, index) => FIRST_CHART_YEAR + index);
}

/** The last whole year, which is the one compared at first. */
export const lastWholeYear = (now = new Date()): number => now.getFullYear() - 1;
