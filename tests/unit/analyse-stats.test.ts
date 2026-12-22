import { describe, expect, it } from 'vitest';
import { changeFromPrevious, peakIndex } from '~/lib/analyse/stats';

describe('peakIndex', () => {
  it('finds the largest value, the first of a tie, and nothing in an empty list', () => {
    expect(peakIndex([3, 9, 4])).toBe(1);
    expect(peakIndex([5, 5])).toBe(0);
    expect(peakIndex([])).toBe(-1);
  });
});

describe('changeFromPrevious', () => {
  it('compares with the step before, wrapping months but not years', () => {
    expect(changeFromPrevious([10, 25, 15], 1, false)).toBe(15);
    expect(changeFromPrevious([10, 25, 15], 0, true)).toBe(-5);
    expect(changeFromPrevious([10, 25, 15], 0, false)).toBeUndefined();
    expect(changeFromPrevious([10], 0, true)).toBeUndefined();
  });
});
