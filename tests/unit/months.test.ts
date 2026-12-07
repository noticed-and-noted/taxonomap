import { describe, expect, it } from 'vitest';
import { baselineFilter, monthScale, monthValues } from '~/lib/analyse/months';

describe("Migration's months", () => {
  const species = [10, 30, 0, 0, 0, 0, 0, 0, 0, 0, 0, 60];

  it('shows records, or sets them against the baseline for each measure', () => {
    const baseline = [100, 300, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2_000_000];
    expect(monthValues('none', species, null)).toEqual(species);
    expect(monthValues('group', species, baseline).slice(0, 2)).toEqual([0.1, 0.1]);
    expect(monthValues('world', species, baseline)[11]).toBe(30);
    expect(monthValues('species', species, null)[11]).toBe(0.6);
  });

  it('falls back to records when a baseline is missing', () => {
    expect(monthValues('group', species, null)).toEqual(species);
  });

  it('scales a month to the average month, leaving an empty month alone', () => {
    const totals = [6, 18, 12];
    expect(monthScale(totals, 1)).toBe(2);
    expect(monthScale(totals, 2)).toBeCloseTo(2 / 3);
    expect(monthScale([0, 4], 1)).toBe(1);
  });

  it("asks for the group's records, or every species', keeping the other conditions", () => {
    const filter = { taxonKey: 5, year: [2000, 2010] as [number, number], country: 'GB' };
    expect(baselineFilter('group', filter, 212)).toEqual({ ...filter, taxonKey: 212 });
    expect(baselineFilter('group', filter, null)).toBeNull();
    expect(baselineFilter('world', filter, 212)).toEqual({ year: [2000, 2010], country: 'GB' });
    expect(baselineFilter('species', filter, 212)).toBeNull();
  });
});

describe("Migration's months with gaps", () => {
  it('reads a missing month of the baseline, or of the totals, as none', () => {
    expect(monthValues('group', [4, 2], [8])).toEqual([0.5, 0]);
    expect(monthValues('world', [4, 2], [2_000_000])).toEqual([2, 0]);
    expect(monthScale([4], 2)).toBe(1);
  });
});
