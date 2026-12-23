/** One-pass NEST over a small grid: its answers, their order, and dropping a filter once a newer one comes. */
import { readFileSync } from 'node:fs';
import { cellToLatLng, gridDisk, latLngToCell } from 'h3-js';
import { createEstimator } from '~/lib/richness/estimator';
import { createGridSession, VALUES_PER_CELL, type GridAnswer, type GridBox } from '~/lib/richness/gridSession';
import { centresOf, neighboursOf } from '~/lib/richness/hexShapes';
import { readMonthlyCounts, type CountFilter } from '~/lib/richness/monthlyCounts';
import { packGrid, type PackedSpecies } from './helpers/monthly-counts';

const WASM = readFileSync('src/lib/richness/one_pass.wasm');
const LEVEL = 3;
const CENTRE = latLngToCell(51.5, 0, LEVEL);
const SPECIES = 60;
const EVERYWHERE: GridBox = { west: -180, south: -90, east: 180, north: 90 };
const ALL: CountFilter = { firstSpecies: 0, lastSpecies: SPECIES, months: 0b1_1111_1111_1111 };
const MAY: CountFilter = { ...ALL, months: 1 << 5 };

/** A made-up cell: common species everywhere, scarcer ones here and there. */
function speciesIn(cell: number): PackedSpecies[] {
  const all = Array.from({ length: SPECIES }, (_unused, species) => ({
    species,
    months: { 6: 1 + ((species * cell) % 4) },
  }));
  return all.filter(({ species }) => species < 8 || (species * 7 + cell * 11) % (5 + (species % 9)) === 0);
}

/** A session over the made-up cells around London, and the answers it gives. */
async function startSession(rings = 2, fill = speciesIn) {
  const grid = Object.fromEntries(gridDisk(CENTRE, rings).map((cell, index) => [cell, fill(index)]));
  const counts = await readMonthlyCounts(packGrid(grid));
  const { cells, species } = counts;
  const size = { cells: cells.length, pairs: species.length, species: SPECIES };
  const answers: GridAnswer[] = [];
  const pause = vi.fn(async () => undefined);
  const ask = createGridSession({
    counts,
    near: neighboursOf(cells),
    centres: centresOf(cells),
    estimator: await createEstimator(WASM, size),
    pause,
    onAnswer: (answer) => answers.push(answer),
  });
  const valuesAt = (answer: GridAnswer, cell: string) => {
    const at = cells.indexOf(cell) * VALUES_PER_CELL;
    return [...answer.values.subarray(at, at + VALUES_PER_CELL)];
  };
  return { ask, answers, cells, pause, valuesAt };
}

describe('grid session', () => {
  it('estimates a cell as the Python reference does', async () => {
    const { ask, answers, valuesAt } = await startSession();
    await ask({ id: 1, filter: ALL, box: EVERYWHERE });
    expect(answers).toHaveLength(1);
    expect(answers[0]!.isWhole).toBe(true);
    const [richness, coverage, depth, records] = valuesAt(answers[0]!, CENTRE);
    expect(richness).toBeCloseTo(27.2098, 2);
    expect(depth).toBeCloseTo(10.1607, 3);
    // Every species here was seen once, so nearly all of what is there is still to be found.
    expect(coverage).toBeCloseTo(1 - (18 * 18) / (18 * 18 + 2));
    expect(records).toBe(19);
    expect(answers[0]!.found[0]).toBe(19);
  });

  it('answers for the cells in view first, then for all of them', async () => {
    const { ask, answers, cells, valuesAt } = await startSession(4);
    const [lat, lng] = cellToLatLng(CENTRE);
    await ask({ id: 1, filter: ALL, box: { west: lng - 0.1, south: lat - 0.1, east: lng + 0.1, north: lat + 0.1 } });
    expect(answers.map(({ isWhole }) => isWhole)).toEqual([false, true]);
    expect(valuesAt(answers[0]!, CENTRE)).toEqual(valuesAt(answers[1]!, CENTRE));
    const edge = cells.at(-1)!;
    expect(valuesAt(answers[0]!, edge)[3]).toBe(0);
    expect(valuesAt(answers[1]!, edge)[3]).toBeGreaterThan(0);
  });

  it('gives no estimate where nothing matches', async () => {
    const { ask, answers, valuesAt } = await startSession();
    await ask({ id: 1, filter: MAY, box: EVERYWHERE });
    expect(valuesAt(answers[0]!, CENTRE)).toEqual([-1, -1, -1, 0]);
  });

  it('drops a filter once a newer one comes, in view or beyond it', async () => {
    const { ask, answers } = await startSession(4);
    const [lat, lng] = cellToLatLng(CENTRE);
    const box = { west: lng - 0.1, south: lat - 0.1, east: lng + 0.1, north: lat + 0.1 };
    await Promise.all([ask({ id: 1, filter: MAY, box }), ask({ id: 2, filter: ALL, box })]);
    expect(answers.map(({ id }) => id)).toEqual([2, 2]);
  });

  it('pauses while counting a large grid, and drops an old filter there too', async () => {
    const RINGS = 47;
    const { ask, answers, cells, pause } = await startSession(RINGS, () => [{ species: 1, months: { 5: 1 } }]);
    expect(cells.length).toBeGreaterThan(6000);
    await Promise.all([ask({ id: 1, filter: ALL, box: EVERYWHERE }), ask({ id: 2, filter: MAY, box: EVERYWHERE })]);
    expect(answers.map(({ id }) => id)).toEqual([2]);
    expect(pause).toHaveBeenCalled();
  });
});
