import { areaCounts } from '~/lib/areaCounts';
import type { OccurrenceFilter } from '~/lib/gbif';

/** How much more (or less) a year has than the one before: records, and distinct species. */
export interface YearTrend {
  /** The year compared with the one before it. */
  year: number;
  records: number;
  species: number;
}

/** Whether a filter picks dates of its own, which a comparison of whole years would ignore. */
function hasDates({ year, eventDate, months }: OccurrenceFilter): boolean {
  return Boolean(year || eventDate || months?.length);
}

/**
 * The last complete year against the one before: records and species gained (positive) or lost (negative). This year is
 * left out, as much of it has yet to be recorded or published.
 * @returns The change, or null for a filter with dates of its own.
 * @throws GbifRequestError or GbifUnavailableError when GBIF cannot answer.
 */
export async function yearTrend(
  filter: OccurrenceFilter,
  signal: AbortSignal,
  today = new Date(),
): Promise<YearTrend | null> {
  if (hasDates(filter)) return null;
  const year = today.getFullYear() - 1;
  const [latest, before] = await Promise.all(
    [year, year - 1].map((counted) => areaCounts({ ...filter, year: [counted, counted] }, signal)),
  );
  return { year, records: latest!.records - before!.records, species: latest!.species - before!.species };
}
