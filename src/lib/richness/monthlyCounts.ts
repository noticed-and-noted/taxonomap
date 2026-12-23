/**
 * Records per hex, species and month, as packed for the richness prototype (`public/prototype/richness`).
 *
 * A gzipped file of flat arrays: hexes, hex-species pairs and rows (one per month a pair has records in), then each
 * hex's id and number of species, each pair's species (as a step from the last) and months, and each row's records.
 */
export interface MonthlyCounts {
  /** H3 cell ids. */
  cells: string[];
  /** Each cell's first pair, and one past the last cell's. */
  firstPairs: Uint32Array;
  /** Each cell's first row, and one past the last cell's. */
  firstRows: Uint32Array;
  /** Each pair's species number, rising within a cell. */
  species: Uint16Array;
  /** Each pair's months with records, a bit each: 0 for no month given, then 1 to 12. */
  months: Uint16Array;
  /** Each row's records, as a code (see `RECORDS_BY_CODE`). */
  codes: Uint8Array;
}

/** What to count: a run of species numbers and the months as bits. */
export interface CountFilter {
  firstSpecies: number;
  lastSpecies: number;
  months: number;
}

/** One cell's records under a filter. */
export interface CellTotals {
  records: number;
  species: number;
  /** Species with one record, and with two. */
  once: number;
  twice: number;
}

/** Where filtered species and records are written, one entry per species still present. */
export interface CountSink {
  species: Uint32Array;
  records: Float32Array;
}

const HEADER_BYTES = 16;
const CODES = 256;
/** Codes below this are the records themselves; above it, each is a step of `CODE_STEP`. */
const EXACT_CODES = 16;
const CODE_STEP = 1.15;

const RECORDS_BY_CODE = Float32Array.from({ length: CODES }, (_unused, code) =>
  code < EXACT_CODES ? code : Math.round(EXACT_CODES * CODE_STEP ** (code - EXACT_CODES)),
);

/** Unzips a file's bytes. */
async function gunzip(zipped: ArrayBuffer): Promise<ArrayBuffer> {
  const stream = new Blob([zipped]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Response(stream).arrayBuffer();
}

/** How many bits are set. */
function countBits(bits: number): number {
  let count = 0;
  for (let left = bits; left; left &= left - 1) count++;
  return count;
}

/** Turns steps between species into species numbers, and finds each cell's first pair and row. */
function indexPairs(speciesPerCell: Uint16Array, species: Uint16Array, months: Uint16Array) {
  const firstPairs = new Uint32Array(speciesPerCell.length + 1);
  const firstRows = new Uint32Array(speciesPerCell.length + 1);
  let pair = 0;
  let row = 0;
  speciesPerCell.forEach((count, cell) => {
    let last = 0;
    for (const end = pair + count; pair < end; pair++) {
      last += species[pair]!;
      species[pair] = last;
      row += countBits(months[pair]!);
    }
    firstPairs[cell + 1] = pair;
    firstRows[cell + 1] = row;
  });
  return { firstPairs, firstRows };
}

/**
 * Reads a packed file.
 * @param zipped The file's bytes, still gzipped.
 */
export async function readMonthlyCounts(zipped: ArrayBuffer): Promise<MonthlyCounts> {
  const file = await gunzip(zipped);
  const [cellCount = 0, pairCount = 0, rowCount = 0] = new Uint32Array(file, 0, 3);
  let offset = HEADER_BYTES;
  const take = (bytes: number) => (offset += bytes) - bytes;

  const ids = new BigUint64Array(file, take(cellCount * BigUint64Array.BYTES_PER_ELEMENT), cellCount);
  const speciesPerCell = new Uint16Array(file, take(cellCount * Uint16Array.BYTES_PER_ELEMENT), cellCount);
  const species = new Uint16Array(file, take(pairCount * Uint16Array.BYTES_PER_ELEMENT), pairCount);
  const months = new Uint16Array(file, take(pairCount * Uint16Array.BYTES_PER_ELEMENT), pairCount);
  const codes = new Uint8Array(file, take(rowCount), rowCount);

  const cells = Array.from(ids, (id) => id.toString(16));
  return { cells, ...indexPairs(speciesPerCell, species, months), species, months, codes };
}

/** A pair's records in the wanted months; its rows start at `row`. */
function recordsInMonths(codes: Uint8Array, row: number, months: number, wanted: number): number {
  let records = 0;
  let at = row;
  for (let left = months; left; left &= left - 1) {
    const month = left & -left;
    if (month & wanted) records += RECORDS_BY_CODE[codes[at]!]!;
    at++;
  }
  return records;
}

/**
 * Counts one cell's records per species under a filter.
 * @param sink Gets each species with records left, and how many.
 * @param start Where in the sink to write from.
 */
export function countCell(
  counts: MonthlyCounts,
  cell: number,
  filter: CountFilter,
  sink: CountSink,
  start: number,
): CellTotals {
  const totals: CellTotals = { records: 0, species: 0, once: 0, twice: 0 };
  let row = counts.firstRows[cell]!;
  for (let pair = counts.firstPairs[cell]!; pair < counts.firstPairs[cell + 1]!; pair++) {
    const species = counts.species[pair]!;
    if (species > filter.lastSpecies) break;
    const months = counts.months[pair]!;
    const isWanted = species >= filter.firstSpecies && (months & filter.months) !== 0;
    const records = isWanted ? recordsInMonths(counts.codes, row, months, filter.months) : 0;
    row += countBits(months);
    if (records === 0) continue;
    sink.species[start + totals.species] = species;
    sink.records[start + totals.species] = records;
    totals.species++;
    totals.records += records;
    if (records === 1) totals.once++;
    if (records === 2) totals.twice++;
  }
  return totals;
}

/**
 * Sample coverage (Chao and Jost 2012): the share of a cell's records that belong to species already found there.
 * @returns From 0 to 1.
 */
export function coverageOf({ records, once, twice }: CellTotals): number {
  if (records < 2) return 0;
  if (once === 0) return 1;
  // Without a species seen twice, the bias-corrected form stands in for it.
  const seenOnce = twice > 0 ? (records - 1) * once : (records - 1) * (once - 1);
  const seenTwice = twice > 0 ? 2 * twice : 2;
  return 1 - (once / records) * (seenOnce / (seenOnce + seenTwice));
}
