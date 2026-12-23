/**
 * Answers filters over one grid of hexes: the cells in view first, then the rest, so a pan finds them done. Works in
 * slices, pausing between them, and drops a filter once a newer one has come.
 */
import type { Estimator } from './estimator';
import { AROUND } from './hexShapes';
import { countCell, coverageOf, type CountFilter, type MonthlyCounts } from './monthlyCounts';

/** Numbers drawn for each cell: richness, coverage, records per species around it, and records. */
export const VALUES_PER_CELL = 4;
const RICHNESS = 0;
const COVERAGE = 1;
const DEPTH = 2;
const RECORDS = 3;
const CELLS_PER_COUNT = 6000;
const CELLS_PER_ESTIMATE = 1500;
/** Above this share of the grid in view, the whole grid is worked out in one go. */
const MOST_IN_VIEW = 0.5;

/** A box on the globe, in degrees; `east` may pass 180. */
export interface GridBox {
  west: number;
  south: number;
  east: number;
  north: number;
}

/** A filter to answer, and what is in view. */
export interface GridQuery {
  id: number;
  filter: CountFilter;
  box: GridBox;
}

/** The answer to a query, for the cells in view or for all of them. */
export interface GridAnswer {
  id: number;
  isWhole: boolean;
  /** `VALUES_PER_CELL` numbers for each cell. */
  values: Float32Array;
  /** Species recorded in each cell. */
  found: Uint32Array;
}

/** What a session works on. */
export interface GridParts {
  counts: MonthlyCounts;
  near: Int32Array;
  centres: Float32Array;
  estimator: Estimator;
  /** Lets newer messages in. */
  pause: () => Promise<void>;
  onAnswer: (answer: GridAnswer) => void;
}

/** Which cells to estimate, and which to count, as an estimate reads its neighbours' records. */
interface Selection {
  isEstimated: Uint8Array;
  isCounted: Uint8Array;
  estimated: number;
}

const FULL_CIRCLE = 360;

/** Whether a cell's centre is in a box. */
function isInside({ west, south, east, north }: GridBox, lat: number, lng: number): boolean {
  const eastOfEdge = (((lng - west) % FULL_CIRCLE) + FULL_CIRCLE) % FULL_CIRCLE;
  return lat >= south && lat <= north && eastOfEdge <= east - west;
}

/** The cells in a box, with those around them. */
function selectInBox({ near, centres, counts }: GridParts, box: GridBox): Selection {
  const cellCount = counts.cells.length;
  const selection = { isEstimated: new Uint8Array(cellCount), isCounted: new Uint8Array(cellCount), estimated: 0 };
  for (let cell = 0; cell < cellCount; cell++) {
    if (!isInside(box, centres[cell * 2]!, centres[cell * 2 + 1]!)) continue;
    selection.isEstimated[cell] = 1;
    selection.estimated++;
    for (const other of near.subarray(cell * AROUND, (cell + 1) * AROUND)) {
      if (other >= 0) selection.isCounted[other] = 1;
    }
  }
  return selection;
}

/** Every cell. */
function selectAll({ counts }: GridParts): Selection {
  const cellCount = counts.cells.length;
  const all = new Uint8Array(cellCount).fill(1);
  return { isEstimated: all, isCounted: all, estimated: cellCount };
}

/** Neighbours without records count as unrecorded, not as places where nothing lives. */
function linkRecorded({ near, estimator }: GridParts): void {
  near.forEach((other, slot) => {
    estimator.near[slot] = other >= 0 && estimator.totals[other]! > 0 ? other : -1;
  });
}

/** Counts the selected cells into the estimator; false when a newer filter has come. */
async function countCells(
  parts: GridParts,
  query: GridQuery,
  selection: Selection,
  answer: GridAnswer,
  isCurrent: () => boolean,
) {
  const { counts, estimator } = parts;
  let pair = 0;
  for (let cell = 0; cell < counts.cells.length; cell++) {
    if (cell % CELLS_PER_COUNT === CELLS_PER_COUNT - 1) await parts.pause();
    if (!isCurrent()) return false;
    estimator.starts[cell] = pair;
    estimator.totals[cell] = 0;
    if (!selection.isCounted[cell]) continue;
    const totals = countCell(counts, cell, query.filter, estimator, pair);
    pair += totals.species;
    estimator.totals[cell] = totals.records;
    answer.found[cell] = totals.species;
    answer.values[cell * VALUES_PER_CELL + COVERAGE] = totals.species ? coverageOf(totals) : -1;
  }
  estimator.starts[counts.cells.length] = pair;
  linkRecorded(parts);
  return true;
}

/** Estimates the selected cells a run at a time; false when a newer filter has come. */
async function estimateCells(parts: GridParts, selection: Selection, isCurrent: () => boolean): Promise<boolean> {
  const cellCount = parts.counts.cells.length;
  for (let from = 0; from < cellCount;) {
    let to = from;
    while (to < cellCount && to - from < CELLS_PER_ESTIMATE && selection.isEstimated[to]) to++;
    if (to === from) {
      from++;
      continue;
    }
    parts.estimator.run(from, to);
    from = to;
    await parts.pause();
    if (!isCurrent()) return false;
  }
  return true;
}

/** Fills in an answer's estimates. */
function copyEstimates({ estimator }: GridParts, selection: Selection, { values, found }: GridAnswer): void {
  for (let cell = 0; cell < found.length; cell++) {
    const at = cell * VALUES_PER_CELL;
    if (!selection.isEstimated[cell]) {
      values[at + RECORDS] = 0;
      continue;
    }
    values[at + RICHNESS] = estimator.richness[cell]!;
    values[at + DEPTH] = estimator.depths[cell]!;
    values[at + RECORDS] = estimator.totals[cell]!;
  }
}

/**
 * Starts a session on a grid.
 * @returns A function that answers a query; it resolves once answered in full, or once a newer query has replaced it.
 */
export function createGridSession(parts: GridParts): (query: GridQuery) => Promise<void> {
  let latest = 0;
  const cellCount = parts.counts.cells.length;

  async function answerFor(query: GridQuery, selection: Selection): Promise<boolean> {
    const isCurrent = () => query.id === latest;
    const answer: GridAnswer = {
      id: query.id,
      isWhole: selection.estimated === cellCount,
      values: new Float32Array(cellCount * VALUES_PER_CELL),
      found: new Uint32Array(cellCount),
    };
    if (!(await countCells(parts, query, selection, answer, isCurrent))) return false;
    if (!(await estimateCells(parts, selection, isCurrent))) return false;
    copyEstimates(parts, selection, answer);
    parts.onAnswer(answer);
    return true;
  }

  return async (query) => {
    latest = query.id;
    const inView = selectInBox(parts, query.box);
    const isWorthwhile = inView.estimated < cellCount * MOST_IN_VIEW;
    if (isWorthwhile && !(await answerFor(query, inView))) return;
    await answerFor(query, selectAll(parts));
  };
}
