/** Says where a hexagon is by the nearest town the map shows, as "12 km NE of Lincoln". */
import { distanceKm } from '~/lib/areas/model';
import { coordinates, full } from '~/lib/format';
import type { LngLat } from '~/lib/gbif/params';

/** A town or city from the basemap's labels. */
export interface TownName {
  name: string;
  place: LngLat;
}

const COMPASS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'] as const;
const HALF_TURN = 180;
const FULL_TURN = 360;
/** Nearer than this, a place goes by the town's own name. */
const AT_TOWN_KM = 6;
/** Further than this, a town says little about where a place is. */
const FURTHEST_KM = 150;

/** The compass point one place is seen in from another. */
function directionFrom(from: LngLat, to: LngLat): string {
  const radians = Math.PI / HALF_TURN;
  const [startLat, endLat] = [from[1] * radians, to[1] * radians];
  const lngDifference = (to[0] - from[0]) * radians;
  const east = Math.sin(lngDifference) * Math.cos(endLat);
  const north = Math.cos(startLat) * Math.sin(endLat) - Math.sin(startLat) * Math.cos(endLat) * Math.cos(lngDifference);
  const bearing = (Math.atan2(east, north) * HALF_TURN) / Math.PI + FULL_TURN;
  return COMPASS[Math.round((bearing / FULL_TURN) * COMPASS.length) % COMPASS.length]!;
}

/** The town nearest a place, and how far it is. */
function nearestTown(place: LngLat, towns: readonly TownName[]): { town: TownName; km: number } | undefined {
  return towns
    .map((town) => ({ town, km: distanceKm(place, town.place) }))
    .reduce<{ town: TownName; km: number } | undefined>(
      (nearest, next) => (nearest && nearest.km <= next.km ? nearest : next),
      undefined,
    );
}

/** What to call a place: the town it is at or how far it is from one, else its coordinates. */
export function placeName(place: LngLat, towns: readonly TownName[]): string {
  const nearest = nearestTown(place, towns);
  if (!nearest || nearest.km > FURTHEST_KM) return coordinates(place[0], place[1]);
  if (nearest.km < AT_TOWN_KM) return nearest.town.name;
  return `${full(Math.round(nearest.km))} km ${directionFrom(nearest.town.place, place)} of ${nearest.town.name}`;
}

/** What to call the ends of a line's legs: the town each is at, or nothing where there isn't one. */
export function legEndName(place: LngLat, towns: readonly TownName[]): string | undefined {
  const nearest = nearestTown(place, towns);
  return nearest && nearest.km < AT_TOWN_KM ? nearest.town.name : undefined;
}
