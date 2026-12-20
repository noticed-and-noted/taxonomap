/**
 * Data for "What's near me": the circle as an occurrence filter, which the results panel lists, and how many
 * species each radius holds (one facet request each).
 */
import { circleToWkt, namedOccurrenceFacets, type OccurrenceFilter } from '~/lib/gbif';

export interface Area {
  lat: number;
  lng: number;
  radiusKm: number;
  /** 1–12: only records from this calendar month (any year). */
  month?: number | undefined;
  /** The map's filters (taxa, dates, basis…), applied inside the circle. */
  filter?: OccurrenceFilter | undefined;
}

/** The circle (and month) as an occurrence filter; the Records tab searches with it. */
export const nearFilter = (area: Area, extra: { taxonKey?: number; classKey?: number } = {}): OccurrenceFilter => ({
  ...area.filter,
  geometry: circleToWkt(area.lat, area.lng, area.radiusKm),
  month: area.month,
  ...extra,
});

/** How many species have records in the area (GBIF's estimate), for the radius menu. */
export async function speciesCountNear(area: Area, signal?: AbortSignal): Promise<number> {
  // One species bucket is the least a facet query can ask for; only the distinct count is wanted.
  const result = await namedOccurrenceFacets(nearFilter(area), ['speciesKey'], {
    facetLimit: 1,
    distinct: ['speciesKey'],
    ...(signal && { signal }),
  });
  return result.distinct?.speciesKey ?? 0;
}
