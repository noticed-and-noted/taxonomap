/** How a cell's records were made and when: what the Stats tab says about recording effort. */
import type { FacetCount } from '~/lib/gbif';

/** Years the records-by-year bars cover, ending this year. */
export const YEARS_SHOWN = 20;

/** The kinds of record the Stats tab tells apart. */
export type RecordKind = 'observations' | 'specimens' | 'other';

/** GBIF's basis of record, grouped: people and machines seeing a living thing, or something kept. */
const KIND_OF_BASIS: Readonly<Record<string, RecordKind>> = {
  HUMAN_OBSERVATION: 'observations',
  MACHINE_OBSERVATION: 'observations',
  OBSERVATION: 'observations',
  PRESERVED_SPECIMEN: 'specimens',
  FOSSIL_SPECIMEN: 'specimens',
  LIVING_SPECIMEN: 'specimens',
  MATERIAL_SAMPLE: 'specimens',
  MATERIAL_CITATION: 'specimens',
};

/** One kind's share of the records. */
export interface RecordKindShare {
  kind: RecordKind;
  records: number;
  /** 0 to 1. */
  share: number;
}

/** Records by kind, largest first, leaving out kinds with none. */
export function recordKinds(basisFacet: readonly FacetCount[]): RecordKindShare[] {
  const totals = new Map<RecordKind, number>();
  for (const { name, count } of basisFacet) {
    const kind = KIND_OF_BASIS[name] ?? 'other';
    totals.set(kind, (totals.get(kind) ?? 0) + count);
  }
  const allRecords = [...totals.values()].reduce((sum, count) => sum + count, 0);
  return [...totals]
    .map(([kind, records]) => ({ kind, records, share: records / allRecords }))
    .sort((first, second) => second.records - first.records);
}

/** One year's bar. */
export interface YearRecords {
  year: number;
  records: number;
}

/** Records in each of the last `YEARS_SHOWN` years up to `thisYear`, oldest first, with years of none at 0. */
export function recentYears(yearFacet: readonly FacetCount[], thisYear: number): YearRecords[] {
  const byYear = new Map(yearFacet.map(({ name, count }) => [Number(name), count]));
  const firstYear = thisYear - YEARS_SHOWN + 1;
  return Array.from({ length: YEARS_SHOWN }, (_unused, index) => {
    const year = firstYear + index;
    return { year, records: byYear.get(year) ?? 0 };
  });
}

/** The run of records, counted from the first ever made, that fell in one year. */
export interface YearSpan {
  year: number;
  from: number;
  to: number;
}

/**
 * Where each shown year sits in the cell's records counted oldest first. Records from before the first shown year
 * come first, as GBIF gives no year for them here.
 */
export function yearSpans(years: readonly YearRecords[], totalRecords: number): YearSpan[] {
  const shownRecords = years.reduce((sum, { records }) => sum + records, 0);
  let counted = Math.max(totalRecords - shownRecords, 0);
  return years.map(({ year, records }) => {
    const span = { year, from: counted, to: counted + records };
    counted = span.to;
    return span;
  });
}
