import { compact, countryName, distance, full, initials, percent } from '~/lib/format';

describe('format', () => {
  it('formats counts compactly and in full', () => {
    expect(compact(1_234_567)).toBe('1.2M');
    expect(compact(950)).toBe('950');
    expect(full(1_234_567)).toBe('1,234,567');
  });

  it('names countries, falling back to the code', () => {
    expect(countryName('gb')).toBe('United Kingdom');
    expect(countryName('not a code')).toBe('not a code');
    expect(countryName('zz')).toBe('Unknown country');
  });

  it('shows distances in metres or kilometres', () => {
    expect(distance(100)).toBe('100 m');
    expect(distance(10_000)).toBe('10 km');
    expect(distance(26_293)).toBe('26.3 km');
  });

  it('shows shares as slivers, tenths under 10% and whole percents above', () => {
    expect(percent(0)).toBe('0.0%');
    expect(percent(0.0004)).toBe('<0.1%');
    expect(percent(0.042)).toBe('4.2%');
    expect(percent(0.0996)).toBe('10%');
    expect(percent(0.374)).toBe('37%');
  });

  it('takes up to two initials', () => {
    expect(initials('red fox cub')).toBe('RF');
    expect(initials('Vulpes')).toBe('V');
  });
});
