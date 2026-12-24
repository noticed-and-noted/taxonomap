/** How far, and which way, one place on Earth is from another. */

/** A place on Earth, as longitude and latitude. */
export type Place = readonly [lng: number, lat: number];

const EARTH_RADIUS_KM = 6371;
const DEGREE = Math.PI / 180;
const FULL_TURN = 360;

/** Compass points clockwise from north, with the arrow that points each way. */
const COMPASS = [
  { name: 'north', arrow: '↑' },
  { name: 'north-east', arrow: '↗' },
  { name: 'east', arrow: '→' },
  { name: 'south-east', arrow: '↘' },
  { name: 'south', arrow: '↓' },
  { name: 'south-west', arrow: '↙' },
  { name: 'west', arrow: '←' },
  { name: 'north-west', arrow: '↖' },
] as const;

/** One of the eight compass points. */
export type CompassPoint = (typeof COMPASS)[number];

/** The great-circle distance between two places, in kilometres. */
export function distanceKm([fromLng, fromLat]: Place, [toLng, toLat]: Place): number {
  const latStep = Math.sin(((toLat - fromLat) * DEGREE) / 2) ** 2;
  const lngStep = Math.sin(((toLng - fromLng) * DEGREE) / 2) ** 2;
  const chord = latStep + Math.cos(fromLat * DEGREE) * Math.cos(toLat * DEGREE) * lngStep;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(chord)));
}

/** The compass point to set off towards, on the shortest way from one place to another. */
export function directionTo([fromLng, fromLat]: Place, [toLng, toLat]: Place): CompassPoint {
  const lngStep = (toLng - fromLng) * DEGREE;
  const east = Math.sin(lngStep) * Math.cos(toLat * DEGREE);
  const north =
    Math.cos(fromLat * DEGREE) * Math.sin(toLat * DEGREE) -
    Math.sin(fromLat * DEGREE) * Math.cos(toLat * DEGREE) * Math.cos(lngStep);
  const bearing = (Math.atan2(east, north) / DEGREE + FULL_TURN) % FULL_TURN;
  return COMPASS[Math.round(bearing / (FULL_TURN / COMPASS.length)) % COMPASS.length]!;
}
