/** What the richness map shows for a zoom, a group and a hex. */
import { binLabels, binsFor, hexLevelAt, likelyRange, readingLines } from '~/lib/richness/view';

it('draws finer hexes closer in', () => {
  expect([1, 3, 5, 7].map((zoom) => hexLevelAt(48.8, zoom))).toEqual([2, 3, 4, 5]);
});

describe('colour bins', () => {
  it('scale with the hex and round to tidy numbers', () => {
    expect(binsFor('richness', 300, 3)).toEqual([30, 75, 120, 170, 210, 260]);
    expect(binsFor('richness', 300, 2).at(-1)).toBe(380);
  });

  it('still rise for a small group', () => {
    expect(binsFor('richness', 2, 3)).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it('are fixed for coverage', () => {
    expect(binLabels('coverage', binsFor('coverage', 300, 3))).toEqual(['0%', '50%', '80%', '95%']);
    expect(binLabels('richness', [1, 2, 3, 4, 5, 1200])).toEqual(['0', '2', '4', '1,200']);
  });
});

it('widens the likely range with the species still unseen', () => {
  expect(likelyRange(180, 180)).toEqual([180, 180]);
  const [low, high] = likelyRange(280, 180);
  expect(low).toBeGreaterThan(180);
  expect(low).toBeLessThan(280);
  expect(high).toBeGreaterThan(450);
});

describe('readingLines', () => {
  const reading = { richness: 212, coverage: 0.934, firmness: 3, records: 6_473_714, found: 180 };

  it('gives the estimate and its range', () => {
    expect(readingLines(reading)).toEqual([
      'About 210 species likely',
      'Probably between 190 and 300',
      '180 recorded, in about 6.5M records',
      'Coverage 93%',
    ]);
  });

  it('says so when the estimate reads low, and leaves out a range with nothing in it', () => {
    expect(readingLines({ ...reading, firmness: 1, richness: 180 }).slice(0, 2)).toEqual([
      'At least 180 species likely',
      '180 recorded, in about 6.5M records',
    ]);
  });

  it('never rounds an estimate below the species found, or coverage up to all', () => {
    const lines = readingLines({ ...reading, richness: 184, found: 183, coverage: 0.998 });
    expect(lines[0]).toBe('About 183 species likely');
    expect(lines.at(-1)).toBe('Coverage over 99%');
    expect(readingLines({ ...reading, coverage: 1 }).at(-1)).toBe('Coverage 100%');
  });

  it('gives no estimate or coverage from too few records', () => {
    expect(readingLines({ ...reading, richness: -1, coverage: -1 })).toEqual([
      'Too few records to estimate',
      '180 recorded, in about 6.5M records',
    ]);
  });
});
