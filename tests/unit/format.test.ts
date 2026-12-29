import {
  monthsLabel,
  roundedArea,
  roundedKm,
  compact,
  coordinates,
  countryName,
  distance,
  full,
  initials,
  percent,
  pluralise,
  timeAgo,
} from '~/lib/format';
import { ringAreaKm2 } from '~/lib/map/ringArea';

describe('format', () => {
  it('formats counts compactly and in full', () => {
    expect(compact(1_234_567)).toBe('1.2M');
    expect(compact(950)).toBe('950');
    expect(full(1_234_567)).toBe('1,234,567');
  });

  it('says how long ago a date was in its largest whole unit', () => {
    const now = new Date('2026-12-19T12:00:00Z');
    expect(timeAgo('2026-12-19', now)).toBe('today');
    expect(timeAgo('2026-12-18', now)).toBe('yesterday');
    expect(timeAgo('2026-12-09', now)).toBe('10 days ago');
    expect(timeAgo('2026-09-01', now)).toBe('3 months ago');
    expect(timeAgo('2019', now)).toBe('7 years ago');
    expect(timeAgo('2027-01-01', now)).toBe('today');
    // Just after midnight and just before it, wherever the tests run.
    expect(timeAgo('2026-12-18', new Date(2026, 11, 19, 0, 5))).toBe('yesterday');
    expect(timeAgo('2026-12-19', new Date(2026, 11, 19, 23, 55))).toBe('today');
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

  it('shows coordinates with hemispheres', () => {
    expect(coordinates(31.2357, 30.0444)).toBe('30.04° N, 31.24° E');
    expect(coordinates(-1.5, -52.5)).toBe('52.50° S, 1.50° W');
  });

  it('rounds areas to two significant figures', () => {
    expect(roundedArea(1234.5)).toBe('1,200 km²');
    expect(roundedArea(0.3842)).toBe('0.38 km²');
    expect(roundedKm(15.52)).toBe('16 km');
  });

  it('measures a ring on the sphere, whichever way it winds', () => {
    const degreeAtEquator: [number, number][] = [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ];
    // One degree square at the equator is about 12,364 km².
    expect(ringAreaKm2(degreeAtEquator)).toBeCloseTo(12_364, -1);
    expect(ringAreaKm2([...degreeAtEquator].reverse())).toBeCloseTo(12_364, -1);
  });

  it('takes up to two initials', () => {
    expect(initials('red fox cub')).toBe('RF');
    expect(initials('Vulpes')).toBe('V');
  });
});

describe('monthsLabel', () => {
  it('names one month, a run by its ends, and counts any other set', () => {
    expect(monthsLabel([5])).toBe('May');
    expect(monthsLabel([6, 4, 5])).toBe('Apr to Jun');
    expect(monthsLabel([1, 3])).toBe('2 months');
  });
});

describe('pluralise', () => {
  it('keeps the singular for one and adds an s for any other count', () => {
    expect(pluralise(1, 'record')).toBe('record');
    expect(pluralise(0, 'record')).toBe('records');
    expect(pluralise(2, 'cell')).toBe('cells');
  });
});
