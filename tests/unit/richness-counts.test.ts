/** Reading the richness prototype's packed records, and counting them under a filter. */
import { countCell, coverageOf, readMonthlyCounts, type CountFilter } from '~/lib/richness/monthlyCounts';
import { packGrid } from './helpers/monthly-counts';

const LONDON = '83194afffffffff';
const PARIS = '831fb4fffffffff';
const EVERY_MONTH = 0b1_1111_1111_1111;
const MAY = 1 << 5;

const GRID = packGrid({
  [LONDON]: [
    { species: 3, months: { 0: 1, 5: 2 } },
    { species: 9, months: { 1: 1 } },
    { species: 40, months: { 5: 17, 12: 4 } },
  ],
  [PARIS]: [{ species: 9, months: { 5: 2 } }],
});

async function count(cell: number, filter: Partial<CountFilter>) {
  const counts = await readMonthlyCounts(GRID);
  const sink = { species: new Uint32Array(8), records: new Float32Array(8) };
  const wanted = { firstSpecies: 0, lastSpecies: 100, months: EVERY_MONTH, ...filter };
  const totals = countCell(counts, cell, wanted, sink, 1);
  return { totals, species: [...sink.species].slice(1), records: [...sink.records].slice(1) };
}

describe('readMonthlyCounts', () => {
  it('unpacks cells and finds where each one starts', async () => {
    const counts = await readMonthlyCounts(GRID);
    expect(counts.cells).toEqual([LONDON, PARIS]);
    expect([...counts.species]).toEqual([3, 9, 40, 9]);
    expect([...counts.firstPairs]).toEqual([0, 3, 4]);
    expect([...counts.firstRows]).toEqual([0, 5, 6]);
  });
});

describe('countCell', () => {
  it('adds up every month, reading large codes as steps', async () => {
    const { totals, species, records } = await count(0, {});
    expect(species.slice(0, 3)).toEqual([3, 9, 40]);
    // Code 17 is one step of 1.15 above 16.
    expect(records.slice(0, 3)).toEqual([3, 1, 22]);
    expect(totals).toEqual({ records: 26, species: 3, once: 1, twice: 0 });
  });

  it('counts only the wanted months, dropping species with none', async () => {
    const { totals, species, records } = await count(0, { months: MAY });
    expect(species.slice(0, 2)).toEqual([3, 40]);
    expect(records.slice(0, 2)).toEqual([2, 18]);
    expect(totals).toEqual({ records: 20, species: 2, once: 0, twice: 1 });
  });

  it('counts only the wanted species, in later cells too', async () => {
    expect((await count(0, { firstSpecies: 5, lastSpecies: 20 })).totals.species).toBe(1);
    expect((await count(1, { firstSpecies: 5, lastSpecies: 20 })).totals).toEqual({
      records: 2,
      species: 1,
      once: 0,
      twice: 1,
    });
  });
});

describe('coverageOf', () => {
  const totals = { records: 10, species: 5, once: 2, twice: 1 };

  it('falls as more species are seen once', () => {
    expect(coverageOf(totals)).toBeCloseTo(1 - 0.2 * (18 / 20));
    expect(coverageOf({ ...totals, once: 0 })).toBe(1);
  });

  it('copes without species seen twice, and with a single record', () => {
    expect(coverageOf({ ...totals, twice: 0 })).toBeCloseTo(1 - 0.2 * (9 / 11));
    expect(coverageOf({ ...totals, records: 1 })).toBe(0);
  });
});
