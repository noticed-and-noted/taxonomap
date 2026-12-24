/**
 * Birthday Beast's search: the animals photographed on a day of the year around a place, in any year. GBIF is sent the
 * day, the month and an area round the place; the player is never asked for a birth year.
 */
import {
  ALLOWED_LICENCE_ENUMS,
  exactCircleRing,
  FACET_PAGE_SIZE,
  occurrenceFacets,
  polygonToWkt,
  round,
  type OccurrenceFilter,
} from '~/lib/gbif';

/** A day of the year. */
export interface Birthday {
  /** 1–12. */
  month: number;
  /** 1–31. */
  day: number;
}

export interface BeastPlace {
  name: string;
  lat: number;
  lng: number;
}

/** How far from the place a search looked, in km, or the whole world. */
export type SearchReach = number | 'world';

/** The searches made in turn, until one finds an animal. Only the area widens: the day never does. */
const REACHES_KM = [10, 50, 200, 1000] as const;

/** The closest search: anything further was widened. */
export const FIRST_REACH_KM: number = REACHES_KM[0];

const ANIMALS_KEY = 1;
/** People photograph each other, and iNaturalist passes those on. */
const HUMAN_KEY = 2_436_436;

/** About 1 km: enough for a town, and no closer to a street. */
const PLACE_DECIMALS = 2;
const KM_PER_DEGREE = 110.574;
/** A circle reaching this far north or south would cross the pole, which WKT can't draw. */
const MAX_CIRCLE_LATITUDE = 89;

/** The place's circle as WKT, its centre rounded. */
function circleAround({ lat, lng }: BeastPlace, radiusKm: number): string {
  const ring = exactCircleRing(round(lat, PLACE_DECIMALS), round(lng, PLACE_DECIMALS), radiusKm);
  return polygonToWkt(ring, PLACE_DECIMALS);
}

/** The searches that can be made round a place, closest first; the world's always can. */
export function reachesFrom({ lat }: BeastPlace): SearchReach[] {
  const circles = REACHES_KM.filter((radiusKm) => Math.abs(lat) + radiusKm / KM_PER_DEGREE < MAX_CIRCLE_LATITUDE);
  return [...circles, 'world'];
}

/** Live animals seen on the day within reach of the place, with a photo that may be shared. */
export function beastFilter({ month, day }: Birthday, place: BeastPlace, reach: SearchReach): OccurrenceFilter {
  return {
    taxonKey: ANIMALS_KEY,
    month,
    day,
    // Observations rather than specimens: a living animal, not a pinned one.
    basisOfRecord: ['HUMAN_OBSERVATION'],
    hasImage: true,
    licences: ALLOWED_LICENCE_ENUMS,
    georeferenced: true,
    ...(reach !== 'world' && { geometry: circleAround(place, reach) }),
  };
}

/** The keys of the species a search finds: one request, for the thousand most recorded at most. */
export async function speciesFound(filter: OccurrenceFilter, signal: AbortSignal): Promise<number[]> {
  const { facets } = await occurrenceFacets(filter, ['speciesKey'], { facetLimit: FACET_PAGE_SIZE, signal });
  return (facets['speciesKey'] ?? []).map((entry) => Number(entry.name)).filter((key) => key !== HUMAN_KEY);
}
