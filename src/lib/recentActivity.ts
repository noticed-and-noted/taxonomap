import { searchOccurrencesByDate, type Occurrence, type OccurrenceFilter } from '~/lib/gbif';
import { yearTrend, type YearTrend } from '~/lib/yearTrend';

/** The newest record of an area, and how its last complete year compares with the one before. */
export interface RecentActivity {
  newest: Occurrence | null;
  /** Null when unknown, or when the area's filter has dates of its own. */
  trend: YearTrend | null;
}

/** The newest record of an area, by event date; null when it has none. */
async function newestRecord(areaFilter: OccurrenceFilter, signal: AbortSignal): Promise<Occurrence | null> {
  const { results } = await searchOccurrencesByDate(areaFilter, { order: 'DESC', limit: 1, offset: 0 }, signal);
  return results[0] ?? null;
}

/**
 * The area's newest record and year-on-year trend.
 * Never throws: a missing stat is better than an error over the counts, which load on their own.
 */
export async function recentActivity(areaFilter: OccurrenceFilter, signal: AbortSignal): Promise<RecentActivity> {
  const missing = () => null;
  const [newest, trend] = await Promise.all([
    newestRecord(areaFilter, signal).catch(missing),
    yearTrend(areaFilter, signal).catch(missing),
  ]);
  return { newest, trend };
}
