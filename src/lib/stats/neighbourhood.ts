/**
 * A cell against the six around it. A species common in the neighbouring cells but rare in this one is probably
 * under-recorded here rather than missing: the same idea as Frescalo, which uses a cell's neighbourhood to judge
 * what its recorders should have found. Expected records are scaled within each class, so a cell where birders
 * outnumber botanists isn't told it's missing plants for that alone.
 */

/** A species is common nearby when it's in at least this share of the neighbouring cells with records. */
const COMMON_NEARBY_SHARE = 2 / 3;
/** Fewer neighbouring cells with records than this is too few to judge by. */
const MIN_CELLS_COMPARED = 3;
/** Expected records below this are too few to call a species missed. */
const MIN_EXPECTED = 20;
/** A species is under-recorded when this cell has under this share of its expected records. */
const UNDER_RECORDED_RATIO = 0.25;
/** The neighbours' high mark, by the nearest-rank method. */
const HIGH_PERCENTILE = 0.9;
/** Species listed. */
const SHOWN_SPECIES = 5;

/** One species' records in a cell. */
export interface SpeciesRecords {
  key: number;
  records: number;
}

/** One class's records in a neighbouring cell, and its most recorded species there. */
export interface NeighbourClass {
  key: number;
  records: number;
  species: readonly SpeciesRecords[];
}

/** What a neighbouring cell holds. */
export interface Neighbour {
  records: number;
  /** Distinct species, as GBIF estimates them. */
  speciesCount: number;
  classes: readonly NeighbourClass[];
}

/** What this cell holds, for the comparison. */
export interface CellRecords {
  /** Records in each class, by class key. */
  classRecords: ReadonlyMap<number, number>;
  /** Records of each species, by species key; a species absent here has none. */
  speciesRecords: ReadonlyMap<number, number>;
}

/** A species recorded less here than its neighbours suggest. */
export interface UnderRecordedSpecies {
  key: number;
  here: number;
  expected: number;
  /** Neighbouring cells it is recorded in. */
  nearbyCells: number;
}

/** One class's species pooled over the neighbouring cells. */
interface PooledClass {
  records: number;
  species: Map<number, { records: number; cells: number }>;
}

/** Adds up each class, and each species within it, over the neighbouring cells. */
function pool(neighbours: readonly Neighbour[]): Map<number, PooledClass> {
  const pooled = new Map<number, PooledClass>();
  for (const neighbour of neighbours) {
    for (const classRecords of neighbour.classes) {
      const entry = pooled.get(classRecords.key) ?? { records: 0, species: new Map() };
      entry.records += classRecords.records;
      for (const { key, records } of classRecords.species) {
        const species = entry.species.get(key) ?? { records: 0, cells: 0 };
        entry.species.set(key, { records: species.records + records, cells: species.cells + 1 });
      }
      pooled.set(classRecords.key, entry);
    }
  }
  return pooled;
}

/** The under-recorded species of one class. */
function underRecordedIn(classKey: number, pooled: PooledClass, cell: CellRecords, minCells: number) {
  const classHere = cell.classRecords.get(classKey) ?? 0;
  const found: UnderRecordedSpecies[] = [];
  for (const [key, nearby] of pooled.species) {
    const expected = (nearby.records / pooled.records) * classHere;
    const here = cell.speciesRecords.get(key) ?? 0;
    const isMissed = nearby.cells >= minCells && expected >= MIN_EXPECTED && here < expected * UNDER_RECORDED_RATIO;
    if (isMissed) found.push({ key, here, expected: Math.round(expected), nearbyCells: nearby.cells });
  }
  return found;
}

/**
 * Species common in the neighbouring cells but with far fewer records here than this cell's recording of their
 * class predicts, biggest shortfall first.
 */
export function underRecorded(cell: CellRecords, neighbours: readonly Neighbour[]): UnderRecordedSpecies[] {
  const compared = neighbours.filter((neighbour) => neighbour.records > 0);
  if (compared.length < MIN_CELLS_COMPARED) return [];
  const minCells = Math.ceil(compared.length * COMMON_NEARBY_SHARE);
  return [...pool(compared)]
    .flatMap(([classKey, pooled]) => underRecordedIn(classKey, pooled, cell, minCells))
    .sort((first, second) => second.expected - second.here - (first.expected - first.here))
    .slice(0, SHOWN_SPECIES);
}

/** The cells around one as a yardstick for its species count. */
export interface NeighbourBenchmark {
  /** Species in a well-recorded cell around here: the 90th percentile, so one hotspot doesn't set it. */
  high: number;
  median: number;
  /** Neighbouring cells with records. */
  cells: number;
}

/**
 * The species the neighbouring cells with records have recorded, as a yardstick: a cell far below them is probably
 * under-recorded, as habitats rarely change that much from one cell to the next. Null with too few to judge by.
 * @param neighbours The cells around, of the same size; with six, the high mark is the richest of them.
 */
export function neighbourBenchmark(
  neighbours: readonly { records: number; speciesCount: number }[],
): NeighbourBenchmark | null {
  const counts = neighbours
    .filter((neighbour) => neighbour.records > 0)
    .map((neighbour) => neighbour.speciesCount)
    .sort((first, second) => first - second);
  if (counts.length < MIN_CELLS_COMPARED) return null;
  const middle = Math.floor(counts.length / 2);
  const median = counts.length % 2 ? counts[middle]! : (counts[middle - 1]! + counts[middle]!) / 2;
  const high = counts[Math.ceil(counts.length * HIGH_PERCENTILE) - 1]!;
  return { high, median, cells: counts.length };
}
