/** What the richness prototype shows for a filter, a place and an answer. */
import {
  BIRD_GROUPS,
  binLabels,
  binsFor,
  filterOf,
  hexLevelAt,
  monthBits,
  readingLines,
  richnessPeak,
} from '~/lib/richness/view';

const PARIS = { lng: 2.3, lat: 48.8 };
const NAIROBI = { lng: 36.8, lat: -1.3 };

describe('monthBits', () => {
  it('takes in records with no month only for the whole year', () => {
    expect(monthBits(1, 12)).toBe(0b1_1111_1111_1111);
    expect(monthBits(4, 6)).toBe(0b111_0000);
  });

  it('runs over the new year', () => {
    expect(monthBits(11, 2)).toBe(0b1_1000_0000_0110);
  });
});

it('makes a filter of a group and months', () => {
  expect(filterOf(BIRD_GROUPS[0]!, 5, 5)).toEqual({ firstSpecies: 0, lastSpecies: 10_898, months: 0b10_0000 });
});

describe('hexLevelAt', () => {
  it('draws finer hexes closer in', () => {
    expect([1, 3, 5, 7].map((zoom) => hexLevelAt({ ...PARIS, zoom }))).toEqual([2, 3, 4, 5]);
  });

  it('stops at 120 km hexes outside western Europe', () => {
    expect(hexLevelAt({ ...NAIROBI, zoom: 9 })).toBe(3);
    expect(hexLevelAt({ ...NAIROBI, zoom: 1 })).toBe(2);
  });
});

describe('colour bins', () => {
  const cell = (richness: number, depth: number) => [richness, 1, depth, 50];

  it('fit the firm hexes, at the reference size', () => {
    const values = Float32Array.from([...cell(300, 900), ...cell(90, 400), ...cell(5000, 10)]);
    expect(richnessPeak(values, 4, 3)).toBe(300);
    expect(richnessPeak(values, 4, 2)).toBe(200);
  });

  it('still rise when no hex is firm', () => {
    expect(richnessPeak(Float32Array.from(cell(40, 10)), 4, 3)).toBe(7);
    const bins = binsFor('richness', 7, 3);
    expect(bins).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it('scale with the hex and round to tidy numbers', () => {
    expect(binsFor('richness', 300, 3)).toEqual([30, 75, 120, 170, 210, 260]);
    expect(binsFor('richness', 300, 2).at(-1)).toBe(380);
  });

  it('are fixed for coverage', () => {
    expect(binLabels('coverage', binsFor('coverage', 300, 3))).toEqual(['0%', '50%', '80%', '95%']);
    expect(binLabels('richness', [1, 2, 3, 4, 5, 1200])).toEqual(['0', '2', '4', '1,200']);
  });
});

describe('readingLines', () => {
  const reading = { richness: 212.4, coverage: 0.934, depth: 400, records: 6_473_714, found: 180 };

  it('says how sure the estimate is', () => {
    expect(readingLines(reading)).toEqual([
      'About 212 species likely',
      '180 recorded, in about 6.5M records',
      'Coverage 93%',
    ]);
    expect(readingLines({ ...reading, depth: 20 })[0]).toBe('At least 212 species likely');
  });

  it('gives no estimate from too few records', () => {
    expect(readingLines({ ...reading, richness: -1 })[0]).toBe('Too few records to estimate');
  });
});
