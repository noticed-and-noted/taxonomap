/**
 * Fairer species counts. A place with more records has more species on its list whatever lives there, so areas are
 * compared by how many species a same-sized random draw of their records would hold (Hurlbert's rarefaction).
 */

/** Lanczos coefficients for the log-gamma function (g = 7), good to about 15 figures. */
const LANCZOS = [
  0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059,
  12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7,
];
const LANCZOS_G = 7;

/** The natural log of (value − 1)!, for value ≥ 1. */
function logGamma(value: number): number {
  const shifted = value - 1;
  const series = LANCZOS.reduce(
    (sum, coefficient, index) => (index ? sum + coefficient / (shifted + index) : sum + coefficient),
    0,
  );
  const base = shifted + LANCZOS_G + 0.5;
  return Math.log(2 * Math.PI) / 2 + (shifted + 0.5) * Math.log(base) - base + Math.log(series);
}

/**
 * The species expected in a random draw of `draw` records.
 * @param counts Records of each species.
 * @returns The expected number, or all the species when the draw takes every record.
 */
export function rarefy(counts: readonly number[], draw: number): number {
  const total = counts.reduce((sum, count) => sum + count, 0);
  if (draw >= total) return counts.length;
  const logAllDraws = logGamma(total + 1) - logGamma(total - draw + 1);
  return counts.reduce((expected, count) => {
    // Too few other records to fill the draw without this species.
    if (total - count < draw) return expected + 1;
    const logDrawsWithout = logGamma(total - count + 1) - logGamma(total - count - draw + 1);
    return expected + 1 - Math.exp(logDrawsWithout - logAllDraws);
  }, 0);
}
