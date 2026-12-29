/** What a dot's records say of its place: grid squares, whereabouts, decades, and one record's facts and page. */
import type { Occurrence } from '~/lib/gbif';
import {
  byDecade,
  commonGridSide,
  gridSideOf,
  gridUncertainties,
  isMostlyRounded,
  squareAround,
  whereabouts,
} from '~/lib/map/dotPlace';
import { accuracyText, recordFacts, recordPage } from '~/lib/map/dotRecord';

const record = (fields: Partial<Occurrence>) => ({ key: 7, ...fields }) as Occurrence;
const within = (metres?: number) => record(metres ? { coordinateUncertaintyInMeters: metres } : {});

describe('squares that records are rounded to', () => {
  it('knows a grid by its half diagonal or half side, as sources round them', () => {
    expect([707, 707.1, 710, 500].map(gridSideOf)).toEqual([1000, 1000, 1000, 1000]);
    expect([1414, 7071].map(gridSideOf)).toEqual([2000, 10_000]);
    expect([undefined, 0, 25, 600].map(gridSideOf)).toEqual([null, null, null, null]);
  });

  it('needs more than half of the records to agree', () => {
    expect(commonGridSide([within(707), within(707), within(10)])).toBe(1000);
    expect(commonGridSide([within(707), within()])).toBeNull();
    expect(isMostlyRounded(51, 100)).toBe(true);
    expect(isMostlyRounded(50, 100)).toBe(false);
  });

  it('asks for every uncertainty that stands for the square', () => {
    const [least, most] = gridUncertainties(1000);
    expect(least).toBe(500);
    expect(most).toBeGreaterThan(710);
  });

  it('outlines a square as wide as it is tall on the ground', () => {
    const [southWest, southEast, northEast] = squareAround([-1.5, 60], 1000);
    const [across, up] = [southEast![0] - southWest![0], northEast![1] - southEast![1]];
    expect(across * Math.cos(Math.PI / 3)).toBeCloseTo(up, 6);
    expect(up * 111.32).toBeCloseTo(1, 3);
  });
});

describe('records by decade', () => {
  it('fills the empty decades between', () => {
    const years = [1987, 1981, 2004].map((year) => ({ name: String(year), count: 2 }));
    expect(byDecade(years)).toEqual([
      { decade: 1980, count: 4 },
      { decade: 1990, count: 0 },
      { decade: 2000, count: 2 },
    ]);
    expect(byDecade([])).toEqual([]);
  });
});

describe('one record', () => {
  it('says where it is in its own words, else by its coordinates', () => {
    expect(whereabouts(record({ locality: ' Leigh Woods ' }))).toBe('Leigh Woods');
    expect(whereabouts(record({ verbatimLocality: 'Clifton' }))).toBe('Clifton');
    expect(whereabouts(record({ decimalLatitude: 51.5, decimalLongitude: -0.12 }))).toContain('51.50° N');
    expect(whereabouts(record({}))).toBe('Not given');
  });

  it('leaves out the facts it lacks', () => {
    const facts = recordFacts(record({ locality: 'Clifton', datasetName: 'Bird survey' }));
    expect(facts.map(({ label }) => label)).toEqual(expect.arrayContaining(['Where', 'Source']));
    expect(facts.map(({ label }) => label)).not.toContain('By');
    expect(recordFacts(record({ publisher: 'Museum' })).at(-1)).toMatchObject({ value: 'Museum' });
    expect(accuracyText(within())).toBeUndefined();
    expect(accuracyText(within(30))).toBe('Accurate to 30 m');
  });

  it('links to its source only over https', () => {
    const labelFor = (references?: string) => recordPage(record(references ? { references } : {})).label;
    expect(labelFor('https://www.inaturalist.org/observations/1')).toBe('View on iNaturalist');
    expect(labelFor('https://example.org/1')).toBe('View at its source');
    const unsafe = [undefined, 'not an address', 'http://example.org/1', 'javascript:alert(1)'];
    expect(unsafe.map(labelFor)).toEqual(unsafe.map(() => 'View on GBIF'));
  });
});
