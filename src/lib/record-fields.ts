/**
 * How a GBIF occurrence record's fields read in the cell's record list: short
 * type codes, dates, accuracy and the names the row and its links use.
 */
import { BASIS_LABELS, distance, MONTHS } from '~/lib/format';
import type { Occurrence, Rank } from '~/lib/gbif';

/** Three-letter codes for GBIF's basis of record, short enough for a narrow column. */
export const TYPE_CODES: Record<string, string> = {
  HUMAN_OBSERVATION: 'OBS',
  MACHINE_OBSERVATION: 'MAC',
  PRESERVED_SPECIMEN: 'SPE',
  LIVING_SPECIMEN: 'LIV',
  FOSSIL_SPECIMEN: 'FOS',
  MATERIAL_SAMPLE: 'SAM',
  MATERIAL_CITATION: 'CIT',
  OCCURRENCE: 'OCC',
  OBSERVATION: 'OBS',
};

/** iNaturalist's wording when the observer, not a threatened-taxon rule, blurred the point. */
const OBSERVER_BLURRED = /request of the observer/i;

/** Taxon for the about page: the species, else whatever the record was named to (a genus or family). */
export function aboutKey(occurrence: Occurrence): number | undefined {
  return occurrence.speciesKey ?? occurrence.acceptedTaxonKey ?? occurrence.taxonKey;
}

/** The rank of the taxon `aboutKey` picks: a species, else the rank the record was named to. */
export function aboutRank(occurrence: Occurrence): Rank {
  return occurrence.speciesKey === undefined ? (occurrence.taxonRank ?? 'SPECIES') : 'SPECIES';
}

/** The accepted name, so the row matches the about page it links to (a synonym's record shows its accepted taxon). */
export function recordScientificName(occurrence: Occurrence): string | undefined {
  return occurrence.species ?? occurrence.acceptedScientificName ?? occurrence.scientificName;
}

/** The parts of an event date's start: year, then month, day and a time to the minute, each when given. */
const EVENT_DATE_START = /^(\d{4})(?:-(\d{2})(?:-(\d{2})(?:T(\d{2}:\d{2}))?)?)?/;

/** The date at the start of an event date, without its time or a range's end. */
const EVENT_DATE_DAY = /^\d{4}(?:-\d{2}(?:-\d{2})?)?/;

/** The record's date as YYYY-MM-DD, or just its year and month, or year, when that's all it has; a range gives its start. */
export function recordDate(occurrence: Occurrence): string | undefined {
  return occurrence.eventDate?.match(EVENT_DATE_DAY)?.[0] ?? (occurrence.year ? String(occurrence.year) : undefined);
}

/** A day of the month with its English ordinal suffix: 1st, 2nd, 3rd, 4th, 11th, 22nd. */
function ordinal(day: number): string {
  const isTeen = Math.floor(day / 10) === 1;
  const suffix = isTeen ? 'th' : (({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[day % 10] ?? 'th');
  return `${day}${suffix}`;
}

/**
 * The record's date in words, its time first when it has one ("14:32, 1st of Jan 2026", "Jan 2026", "2026");
 * a range reads as its start.
 */
export function recordDateInWords(occurrence: Occurrence): string | undefined {
  const parts = occurrence.eventDate?.match(EVENT_DATE_START);
  if (!parts) return occurrence.year ? String(occurrence.year) : undefined;
  const [, year, month, day, time] = parts;
  if (!month) return year;
  const monthYear = `${MONTHS[Number(month) - 1]} ${year}`;
  if (!day) return monthYear;
  const date = `${ordinal(Number(day))} of ${monthYear}`;
  return time ? `${time}, ${date}` : date;
}

/**
 * The record's date in as few characters as a narrow column needs: "24 Nov" this year, "Nov 2019" in
 * another, else the year alone; a range reads as its start.
 * @param thisYear The viewer's current year.
 */
export function recordShortDate(occurrence: Occurrence, thisYear: number): string | undefined {
  const parts = occurrence.eventDate?.match(EVENT_DATE_START);
  if (!parts) return occurrence.year ? String(occurrence.year) : undefined;
  const [, year, month, day] = parts;
  if (!month) return year;
  const monthName = MONTHS[Number(month) - 1];
  if (day && Number(year) === thisYear) return `${Number(day)} ${monthName}`;
  return `${monthName} ${year}`;
}

/**
 * The record's full event date and time for the date's tooltip ("2024-05-06 10:00:00 UTC", or a range
 * such as "2010-10-14 – 2010-10-20"); undefined when the date alone is all it has.
 */
export function recordDateTime(occurrence: Occurrence): string | undefined {
  const eventDate = occurrence.eventDate;
  if (!eventDate || eventDate === recordDate(occurrence)) return undefined;
  return eventDate.replaceAll('T', ' ').replaceAll('Z', ' UTC').replace('/', ' – ');
}

/** The record's recorders: GBIF splits them on "|", and filters by each name as split. A name listed twice shows once. */
export function recordRecorders(occurrence: Occurrence): string[] {
  const names = (occurrence.recordedBy ?? '').split('|').map((recorder) => recorder.trim());
  return [...new Set(names.filter(Boolean))];
}

/** The basis of record in words, for the type code's tooltip. */
export function typeLabel(occurrence: Occurrence): string {
  return (
    (occurrence.basisOfRecord && (BASIS_LABELS[occurrence.basisOfRecord] ?? occurrence.basisOfRecord)) || 'Unknown'
  );
}

/** The type column's short code, or a dash when the record has none. */
export function typeCode(occurrence: Occurrence): string {
  return TYPE_CODES[occurrence.basisOfRecord ?? ''] ?? '—';
}

/** How precise the point is ("Within 1 km"), noting when the observer blurred it; '' when unknown. */
export function accuracy(occurrence: Occurrence): string {
  const metres = occurrence.coordinateUncertaintyInMeters;
  if (!metres) return '';
  const blurred = OBSERVER_BLURRED.test(occurrence.informationWithheld ?? '') ? ' · blurred by observer' : '';
  return `Within ${distance(metres)}${blurred}`;
}
