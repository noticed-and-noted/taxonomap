/**
 * How many species a cell likely holds, and how much of that its records have found, from each species' record
 * count alone. Chao1 estimates the species not yet recorded from how many are known from one or two records;
 * rarefaction gives the species a smaller sample of the same records would be expected to hold, which draws the
 * species accumulation curve without needing the records' order.
 */

/** Below this share of likely species found, a cell's recording is patchy. */
const FAIR_COMPLETENESS = 0.5;
/** From this share, a cell is well recorded (studies of gridded GBIF data use 0.8 to 0.9). */
const WELL_RECORDED_COMPLETENESS = 0.8;
/** Points along the accumulation curve. */
const CURVE_POINTS = 40;
/** Factorials up to this are summed exactly; above it Stirling's series is accurate to well past display. */
const EXACT_FACTORIAL_LIMIT = 256;

/** How well a cell is recorded, in words. */
export type CompletenessLevel = 'patchy' | 'fair' | 'well recorded';

/** One point of the accumulation curve: species expected among the first `records` records. */
export interface CurvePoint {
  records: number;
  species: number;
}

/**
 * The Chao1 estimate of species present: those recorded plus an estimate of those missed, from the species seen
 * exactly once and exactly twice. Uses the bias-corrected form when no species is seen twice.
 * @param recordCounts Each recorded species' number of records.
 */
export function chao1(recordCounts: readonly number[]): number {
  const singletons = recordCounts.filter((count) => count === 1).length;
  const doubletons = recordCounts.filter((count) => count === 2).length;
  const unseen = doubletons > 0 ? (singletons * singletons) / (2 * doubletons) : (singletons * (singletons - 1)) / 2;
  return recordCounts.length + unseen;
}

/** The share of likely species found (0 to 1), from species recorded and the Chao1 estimate. */
export function completeness(recorded: number, estimated: number): number {
  return estimated > 0 ? recorded / estimated : 0;
}

/** Puts a completeness share in words. */
export function completenessLevel(share: number): CompletenessLevel {
  if (share >= WELL_RECORDED_COMPLETENESS) return 'well recorded';
  return share >= FAIR_COMPLETENESS ? 'fair' : 'patchy';
}

/** ln(n!), exact for small n and by Stirling's series above. */
function logFactorial(value: number): number {
  if (value <= EXACT_FACTORIAL_LIMIT) {
    let sum = 0;
    for (let factor = 2; factor <= value; factor++) sum += Math.log(factor);
    return sum;
  }
  return (
    value * Math.log(value) - value + 0.5 * Math.log(2 * Math.PI * value) + 1 / (12 * value) - 1 / (360 * value ** 3)
  );
}

/** ln of n choose k. */
function logChoose(total: number, chosen: number): number {
  return logFactorial(total) - logFactorial(chosen) - logFactorial(total - chosen);
}

/** How many species share each record count, so the sums below run once per distinct count. */
function speciesByCount(recordCounts: readonly number[]): Map<number, number> {
  const tally = new Map<number, number>();
  for (const count of recordCounts) tally.set(count, (tally.get(count) ?? 0) + 1);
  return tally;
}

/**
 * Species expected in a random sample of `sample` of the records (rarefaction): each species counts by the
 * chance at least one of its records is drawn.
 */
export function expectedSpecies(recordCounts: readonly number[], sample: number): number {
  const total = recordCounts.reduce((sum, count) => sum + count, 0);
  if (sample >= total) return recordCounts.length;
  const logAllSamples = logChoose(total, sample);
  let expected = 0;
  for (const [count, species] of speciesByCount(recordCounts)) {
    const left = total - count;
    const missChance = left < sample ? 0 : Math.exp(logChoose(left, sample) - logAllSamples);
    expected += species * (1 - missChance);
  }
  return expected;
}

/** The species accumulation curve, from no records to all of them. */
export function accumulationCurve(recordCounts: readonly number[]): CurvePoint[] {
  const total = recordCounts.reduce((sum, count) => sum + count, 0);
  return Array.from({ length: CURVE_POINTS + 1 }, (_unused, step) => {
    const records = Math.round((total * step) / CURVE_POINTS);
    return { records, species: expectedSpecies(recordCounts, records) };
  });
}

/** Species the last `share` of the records added, by rarefying to the rest: how fast new species still turn up. */
export function recentGain(recordCounts: readonly number[], share: number): number {
  const total = recordCounts.reduce((sum, count) => sum + count, 0);
  const earlier = Math.round(total * (1 - share));
  return recordCounts.length - expectedSpecies(recordCounts, earlier);
}
