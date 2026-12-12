/**
 * How well a cell's records cover its species, from each species' record count alone. Chao1 gives the fewest
 * species the cell likely holds, from how many are known from one or two records; rarefaction draws the species accumulation curve without needing the
 * records' order, and extrapolation carries it on. Every figure is a floor: no count of what was recorded can show
 * a group nobody records.
 */

/** Below these, the rare species an estimate rests on are too few to say how many are missing (Kusumoto et al. 2023). */
const MIN_SPECIES = 6;
/** KnowBR's floor for its Poor class (Lobo et al. 2018). */
const MIN_RECORDS_PER_SPECIES = 3;
/**
 * Troia & McManamay's (2016) tiers for GBIF grid cells, highest first: high, moderate and low. A cell meets a tier
 * when it has the records, the share found and a curve as flat as the tier asks. Conventions, not measurements;
 * they used Chao2, we use Chao1.
 */
const SURVEY_TIERS: readonly { minRecords: number; minCompleteness: number; maxSlope: number }[] = [
  { minRecords: 50, minCompleteness: 0.8, maxSlope: 0.05 },
  { minRecords: 25, minCompleteness: 0.7, maxSlope: 0.1 },
  { minRecords: 10, minCompleteness: 0.6, maxSlope: 0.15 },
];
/** Points along the accumulation curve. */
const CURVE_POINTS = 40;
/** Points along its extrapolation, which goes no further than twice the records (Chao et al. 2014). */
const EXTENSION_POINTS = 10;
/** Factorials up to this are summed exactly; above it Stirling's series is accurate to well past display. */
const EXACT_FACTORIAL_LIMIT = 256;

/** How well a cell is recorded, in words. */
export type RecordingLevel = 'poorly recorded' | 'fairly recorded' | 'well recorded';

/** One point of the accumulation curve: species expected among the first `records` records. */
export interface CurvePoint {
  records: number;
  species: number;
}

/** The figures every estimate here is built from. */
interface RareTail {
  species: number;
  records: number;
  /** Species with exactly one record. */
  singletons: number;
  /** Species with exactly two records. */
  doubletons: number;
}

/** Counts the species, the records, and the species seen once and twice. */
function rareTail(recordCounts: readonly number[]): RareTail {
  return {
    species: recordCounts.length,
    records: recordCounts.reduce((sum, count) => sum + count, 0),
    singletons: recordCounts.filter((count) => count === 1).length,
    doubletons: recordCounts.filter((count) => count === 2).length,
  };
}

/** Chao1's estimate of the species not yet recorded, in its bias-corrected form (Chao 2005). */
function unseenSpecies({ records, singletons, doubletons }: RareTail): number {
  if (records === 0) return 0;
  return (((records - 1) / records) * singletons * (singletons - 1)) / (2 * (doubletons + 1));
}

/**
 * The bias-corrected Chao1 estimate: species recorded plus those likely missed. It is a floor, not a best guess.
 * @param recordCounts Each recorded species' number of records.
 */
export function chao1(recordCounts: readonly number[]): number {
  const tail = rareTail(recordCounts);
  return tail.species + unseenSpecies(tail);
}

/**
 * True when there is enough to estimate the species missing: enough species and records per species, at least one
 * species seen twice, and not every species seen once. Below this every estimator falls back to about the species
 * already found, which makes a thin cell look complete.
 */
export function canEstimate(recordCounts: readonly number[]): boolean {
  const { species, records, singletons, doubletons } = rareTail(recordCounts);
  return (
    species >= MIN_SPECIES && records / species >= MIN_RECORDS_PER_SPECIES && doubletons > 0 && singletons < species
  );
}

/** New species per record at the end of the accumulation curve: the share of records that are a species' only one. */
export function finalSlope(recordCounts: readonly number[]): number {
  const { records, singletons } = rareTail(recordCounts);
  return records > 0 ? singletons / records : 0;
}

/** Troia & McManamay's tiers: a cell's tier runs from 0 (meets none) to this (meets the high tier). */
export const RECORDING_TIERS = SURVEY_TIERS.length;

/**
 * The highest of Troia & McManamay's (2016) tiers a cell meets: 3 for high, 2 moderate, 1 low, 0 none.
 * @param recordCounts Each recorded species' number of records.
 */
export function recordingTier(recordCounts: readonly number[]): number {
  const slope = finalSlope(recordCounts);
  const { species, records } = rareTail(recordCounts);
  const completeness = species / chao1(recordCounts);
  const index = SURVEY_TIERS.findIndex(
    (tier) => records >= tier.minRecords && completeness >= tier.minCompleteness && slope <= tier.maxSlope,
  );
  return index < 0 ? 0 : RECORDING_TIERS - index;
}

/**
 * Puts a cell's recording in words by its tier: the high tier is well recorded, the moderate and low tiers fairly
 * recorded, and a cell meeting none poorly recorded.
 */
export function recordingLevel(recordCounts: readonly number[]): RecordingLevel {
  const tier = recordingTier(recordCounts);
  if (tier === RECORDING_TIERS) return 'well recorded';
  return tier > 0 ? 'fairly recorded' : 'poorly recorded';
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

/**
 * The accumulation curve carried on past the records found, up to twice as many (Chao et al. 2014), with Chao1's
 * unseen species as where it levels off. Starts at the records found.
 */
export function curveExtension(recordCounts: readonly number[]): CurvePoint[] {
  const tail = rareTail(recordCounts);
  const unseen = unseenSpecies(tail);
  return Array.from({ length: EXTENSION_POINTS + 1 }, (_unused, step) => {
    const extra = Math.round((tail.records * step) / EXTENSION_POINTS);
    const missedChance = unseen > 0 ? 1 - tail.singletons / (tail.records * unseen + tail.singletons) : 1;
    return { records: tail.records + extra, species: tail.species + unseen * (1 - missedChance ** extra) };
  });
}

/** Species the last `share` of the records added, by rarefying to the rest: how fast new species still turn up. */
export function recentGain(recordCounts: readonly number[], share: number): number {
  const total = recordCounts.reduce((sum, count) => sum + count, 0);
  const earlier = Math.round(total * (1 - share));
  return recordCounts.length - expectedSpecies(recordCounts, earlier);
}
