import type { Occurrence } from '~/lib/gbif';
import {
  aboutKey,
  aboutRank,
  accuracy,
  recordDate,
  recordDateInWords,
  recordDateTime,
  recordShortDate,
  recordRecorders,
  recordScientificName,
  typeCode,
  typeLabel,
} from '~/lib/record-fields';

const record = (fields: Partial<Occurrence>) => ({ key: 1, ...fields }) as Occurrence;

describe('record fields', () => {
  it('splits the recorders as GBIF does, each name once', () => {
    expect(recordRecorders(record({ recordedBy: 'Ann | Bo|Ann| ' }))).toEqual(['Ann', 'Bo']);
    expect(recordRecorders(record({}))).toEqual([]);
  });

  it('links to the species, else the taxon the record was named to', () => {
    expect(aboutKey(record({ speciesKey: 5, acceptedTaxonKey: 6, taxonKey: 7 }))).toBe(5);
    expect(aboutKey(record({ acceptedTaxonKey: 6, taxonKey: 7 }))).toBe(6);
    expect(aboutKey(record({ taxonKey: 7 }))).toBe(7);
  });

  it('gives the linked taxon’s rank: a species, else the rank the record was named to', () => {
    expect(aboutRank(record({ speciesKey: 5, taxonRank: 'SUBSPECIES' }))).toBe('SPECIES');
    expect(aboutRank(record({ taxonKey: 136, taxonRank: 'CLASS' }))).toBe('CLASS');
    // A record that names no rank is taken as a species.
    expect(aboutRank(record({ taxonKey: 136 }))).toBe('SPECIES');
  });

  it('prefers the accepted species name', () => {
    expect(recordScientificName(record({ species: 'Vulpes vulpes', scientificName: 'Canis vulpes L.' }))).toBe(
      'Vulpes vulpes',
    );
    expect(recordScientificName(record({ scientificName: 'Canis vulpes L.' }))).toBe('Canis vulpes L.');
  });

  it('shows the event date, else the year', () => {
    expect(recordDate(record({ eventDate: '2024-05-06T10:00:00' }))).toBe('2024-05-06');
    expect(recordDate(record({ eventDate: '2024-05' }))).toBe('2024-05');
    expect(recordDate(record({ year: 1999 }))).toBe('1999');
    expect(recordDate(record({}))).toBeUndefined();
  });

  it('gives the start of a range, as a date that can be read back', () => {
    expect(recordDate(record({ eventDate: '2023/2024' }))).toBe('2023');
    expect(recordDate(record({ eventDate: '2024-05/2024-06' }))).toBe('2024-05');
    expect(recordDate(record({ eventDate: '2024-05-01/2024-05-03' }))).toBe('2024-05-01');
    expect(recordDateTime(record({ eventDate: '2023/2024' }))).toBe('2023 – 2024');
  });

  it('shortens the date: day and month this year, month and year before, else the year', () => {
    expect(recordShortDate(record({ eventDate: '2026-11-04T10:00:00' }), 2026)).toBe('4 Nov');
    expect(recordShortDate(record({ eventDate: '2019-11-04' }), 2026)).toBe('Nov 2019');
    expect(recordShortDate(record({ eventDate: '2026-03' }), 2026)).toBe('Mar 2026');
    expect(recordShortDate(record({ eventDate: '2026-11-22/2026-11-23' }), 2026)).toBe('22 Nov');
    expect(recordShortDate(record({ eventDate: '2019' }), 2026)).toBe('2019');
    expect(recordShortDate(record({ year: 1999 }), 2026)).toBe('1999');
    expect(recordShortDate(record({}), 2026)).toBeUndefined();
  });

  it('writes the date in words, the time first when it has one', () => {
    expect(recordDateInWords(record({ eventDate: '2026-01-01' }))).toBe('1st of Jan 2026');
    expect(recordDateInWords(record({ eventDate: '2026-08-05T14:07:30' }))).toBe('14:07, 5th of Aug 2026');
    expect(recordDateInWords(record({ eventDate: '2026-11-22T09:24Z/2026-11-23' }))).toBe('09:24, 22nd of Nov 2026');
    expect(recordDateInWords(record({ eventDate: '2026-03-13' }))).toBe('13th of Mar 2026');
    expect(recordDateInWords(record({ eventDate: '2026-03-23' }))).toBe('23rd of Mar 2026');
    expect(recordDateInWords(record({ eventDate: '2026-03' }))).toBe('Mar 2026');
    expect(recordDateInWords(record({ eventDate: '2026' }))).toBe('2026');
    expect(recordDateInWords(record({ year: 1999 }))).toBe('1999');
    expect(recordDateInWords(record({}))).toBeUndefined();
  });

  it('gives the full date and time for the tooltip, only when there is more than the date', () => {
    expect(recordDateTime(record({ eventDate: '2024-05-06T10:00:00' }))).toBe('2024-05-06 10:00:00');
    expect(recordDateTime(record({ eventDate: '2026-11-02T17:36:18Z' }))).toBe('2026-11-02 17:36:18 UTC');
    expect(recordDateTime(record({ eventDate: '2010-10-14T09:24/2010-10-14T09:49' }))).toBe(
      '2010-10-14 09:24 – 2010-10-14 09:49',
    );
    expect(recordDateTime(record({ eventDate: '2024-05-06' }))).toBeUndefined();
    expect(recordDateTime(record({ year: 1999 }))).toBeUndefined();
  });

  it('codes and labels the basis of record', () => {
    expect(typeCode(record({ basisOfRecord: 'FOSSIL_SPECIMEN' }))).toBe('FOS');
    expect(typeCode(record({}))).toBe('—');
    expect(typeLabel(record({}))).toBe('Unknown');
    expect(typeLabel(record({ basisOfRecord: 'HUMAN_OBSERVATION' }))).toBe('Human observation');
    expect(typeLabel(record({ basisOfRecord: 'NEW_BASIS' as NonNullable<Occurrence['basisOfRecord']> }))).toBe(
      'NEW_BASIS',
    );
  });

  it('notes when the observer blurred the point', () => {
    expect(accuracy(record({}))).toBe('');
    expect(accuracy(record({ coordinateUncertaintyInMeters: 100 }))).toBe('Within 100 m');
    expect(
      accuracy(
        record({
          coordinateUncertaintyInMeters: 100,
          informationWithheld: 'Coordinates obscured at the request of the observer',
        }),
      ),
    ).toBe('Within 100 m · blurred by observer');
  });
});
