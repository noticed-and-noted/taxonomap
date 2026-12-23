/** Runs one-pass NEST (scripts/richness/one_pass.c) over a grid, in WebAssembly memory the filter writes straight into. */
import { AROUND } from './hexShapes';

const WORD = 4;
/** SIMD reads four numbers at a time, from addresses that are multiples of this. */
const VECTOR_BYTES = 16;
const PAGE_BYTES = 65_536;
const LANES = 4;
const TALLY_WORDS = 4;

interface EstimatorExports extends WebAssembly.Exports {
  __heap_base: WebAssembly.Global<'i32'>;
  estimate: (...numbers: number[]) => void;
}

/** How much room a grid needs. */
export interface GridSize {
  cells: number;
  /** Hex and species pairs, unfiltered. */
  pairs: number;
  /** One more than the largest species number. */
  species: number;
}

/** The estimator's inputs, to fill before a run, and its answers. */
export interface Estimator {
  /** Each cell's first pair, and one past the last cell's. */
  starts: Uint32Array;
  species: Uint32Array;
  records: Float32Array;
  /** `AROUND` cells for each cell, -1 for none. */
  near: Int32Array;
  /** Each cell's records. */
  totals: Float32Array;
  /** Estimated species; -1 where there is too little to judge. */
  richness: Float32Array;
  /** Records per species over the cell and its neighbours; -1 where there is too little to judge. */
  depths: Float32Array;
  /** Estimates the cells from `from` up to `to`. */
  run: (from: number, to: number) => void;
}

const roundUp = (value: number, step: number) => Math.ceil(value / step) * step;

/** Hands out aligned blocks of memory from `start`, growing the memory to fit. */
function createArena(memory: WebAssembly.Memory, start: number): (words: number) => number {
  let end = roundUp(start, VECTOR_BYTES);
  return (words) => {
    const address = end;
    end = roundUp(end + words * WORD, VECTOR_BYTES);
    const missing = end - memory.buffer.byteLength;
    if (missing > 0) memory.grow(Math.ceil(missing / PAGE_BYTES));
    return address;
  };
}

/** Where each of the estimator's blocks starts. */
function reserveBlocks(reserve: (words: number) => number, { cells, pairs, species }: GridSize) {
  const mostSpecies = roundUp(species + LANES, LANES);
  return {
    mostSpecies,
    starts: reserve(cells + 1),
    species: reserve(pairs),
    records: reserve(pairs),
    near: reserve(cells * AROUND),
    totals: reserve(cells),
    tallies: reserve(mostSpecies * TALLY_WORDS),
    listed: reserve(mostSpecies),
    work: reserve(mostSpecies * LANES),
    depths: reserve(cells),
    richness: reserve(cells),
  };
}

/**
 * Prepares the estimator for a grid.
 * @param wasm The bytes of one_pass.wasm.
 */
export async function createEstimator(wasm: BufferSource, size: GridSize): Promise<Estimator> {
  const memory = new WebAssembly.Memory({ initial: 4 });
  const { instance } = await WebAssembly.instantiate(wasm, { env: { memory } });
  const { estimate, __heap_base: heapBase } = instance.exports as EstimatorExports;
  const at = reserveBlocks(createArena(memory, heapBase.value), size);
  const { cells, pairs } = size;
  // Growing the memory replaces its buffer, so the views come after every block is reserved.
  const { buffer } = memory;
  return {
    starts: new Uint32Array(buffer, at.starts, cells + 1),
    species: new Uint32Array(buffer, at.species, pairs),
    records: new Float32Array(buffer, at.records, pairs),
    near: new Int32Array(buffer, at.near, cells * AROUND),
    totals: new Float32Array(buffer, at.totals, cells),
    richness: new Float32Array(buffer, at.richness, cells),
    depths: new Float32Array(buffer, at.depths, cells),
    run: (from, to) => {
      const inputs = [at.starts, at.species, at.records, at.near, at.totals];
      const workspace = [at.tallies, at.listed, at.work, at.mostSpecies];
      estimate(...inputs, from, to, ...workspace, at.depths, at.richness);
    },
  };
}
