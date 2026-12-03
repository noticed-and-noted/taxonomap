import { afterEach, describe, expect, it, vi } from 'vitest';
import { changeLabel, createChangeCounter, knownChange, spreadCellChange } from '~/lib/analyse/cellChange';
import { cellSeries, type SpreadCells } from '~/lib/analyse/spread';
import { HOVER_DELAY_MS, rememberCount } from '~/lib/map/cellCounts';

const occurrenceCount = vi.hoisted(() => vi.fn());
vi.mock('~/lib/gbif', async (importOriginal) => ({
  ...(await importOriginal<typeof import('~/lib/gbif')>()),
  occurrenceCount,
}));

const cells: SpreadCells = {
  tiles: [],
  hexes: new Map(),
  firstYears: new Map([['cell', 2019]]),
  countsBefore: new Map([['cell', 3]]),
  countsByYear: new Map([
    [2019, new Map([['cell', 10]])],
    [2020, new Map([['cell', 4]])],
  ]),
};

describe('changeLabel', () => {
  it('says which way the records moved and names the step before', () => {
    expect(changeLabel(12, 'Feb')).toBe('Up 12 records since Feb');
    expect(changeLabel(-1, '2019')).toBe('Down 1 record since 2019');
    expect(changeLabel(0, 'Feb')).toBe('No change since Feb');
  });
});

describe('spreadCellChange', () => {
  it('counts the records a year adds when counting up to it', () => {
    expect(spreadCellChange(cells, 'cell', 2020, false)).toBe(4);
  });

  it('compares with the year before when counting each year alone', () => {
    expect(spreadCellChange(cells, 'cell', 2020, true)).toBe(-6);
  });

  it('counts a cell missing from both years as no change', () => {
    expect(spreadCellChange(cells, 'elsewhere', 2020, true)).toBe(0);
  });

  it('has no change for the first loaded year counted alone', () => {
    expect(spreadCellChange(cells, 'cell', 2019, true)).toBeNull();
  });
});

describe('knownChange', () => {
  const may = { taxonKey: 1, months: [5] };
  const april = { taxonKey: 1, months: [4] };

  it('waits for both months’ exact counts, then gives the difference', () => {
    const wkt = 'POLYGON((0 0,1 0,1 1,0 0))';
    expect(knownChange(may, april, wkt)).toBeNull();
    rememberCount(may, wkt, 30);
    expect(knownChange(may, april, wkt)).toBeNull();
    rememberCount(april, wkt, 12);
    expect(knownChange(may, april, wkt)).toBe(18);
  });
});

describe('createChangeCounter', () => {
  afterEach(() => vi.useRealTimers());

  it('fetches both months for the cell under the pointer, and nothing once cancelled', async () => {
    vi.useFakeTimers();
    occurrenceCount.mockImplementation(async (filter: { months: number[] }) => filter.months[0]!);
    const heard: string[] = [];
    const counter = createChangeCounter((wkt) => heard.push(wkt));
    counter.hover({ taxonKey: 2, months: [6] }, { taxonKey: 2, months: [5] }, 'A');
    await vi.advanceTimersByTimeAsync(HOVER_DELAY_MS);
    expect(heard).toEqual(['A', 'A']);

    counter.hover({ taxonKey: 2, months: [8] }, { taxonKey: 2, months: [7] }, 'B');
    counter.cancel();
    await vi.advanceTimersByTimeAsync(HOVER_DELAY_MS);
    expect(heard).toEqual(['A', 'A']);
  });
});

describe('cellSeries', () => {
  it('runs on from the records before the range when counting up to each year', () => {
    expect(cellSeries(cells, 'cell', [2019, 2021], false)).toEqual([13, 17, 17]);
  });

  it('counts each year alone', () => {
    expect(cellSeries(cells, 'cell', [2019, 2021], true)).toEqual([10, 4, 0]);
  });

  it('starts from nothing for a cell with no records before the range', () => {
    expect(cellSeries(cells, 'elsewhere', [2019, 2020], false)).toEqual([0, 0]);
  });
});
