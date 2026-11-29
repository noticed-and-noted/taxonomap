import { describe, expect, it } from 'vitest';
import { changeLabel, spreadCellChange } from '~/lib/analyse/cellChange';
import { cellSeries, type SpreadCells } from '~/lib/analyse/spread';

const cells: SpreadCells = {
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

  it('has no change for the first loaded year counted alone', () => {
    expect(spreadCellChange(cells, 'cell', 2019, true)).toBeNull();
  });
});

describe('cellSeries', () => {
  it('runs on from the records before the range when counting up to each year', () => {
    expect(cellSeries(cells, 'cell', [2019, 2021], false)).toEqual([13, 17, 17]);
  });

  it('counts each year alone', () => {
    expect(cellSeries(cells, 'cell', [2019, 2021], true)).toEqual([10, 4, 0]);
  });
});
