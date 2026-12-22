/** Figures for Analyse's stats strip, from the values its chart already holds. */

/**
 * @returns Where the largest value sits (the first, on a tie), or -1 with no values.
 */
export function peakIndex(values: readonly number[]): number {
  let peak = -1;
  values.forEach((value, index) => {
    if (peak === -1 || value > values[peak]!) peak = index;
  });
  return peak;
}

/**
 * The change from the step before. Months wrap, so January compares with December; years don't.
 * @returns undefined for a first year, or with fewer than two values.
 */
export function changeFromPrevious(values: readonly number[], index: number, wraps: boolean): number | undefined {
  if (values.length < 2 || (!wraps && index === 0)) return undefined;
  const previous = values[(index - 1 + values.length) % values.length]!;
  return values[index]! - previous;
}
