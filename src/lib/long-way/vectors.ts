/** Points on the globe as unit vectors, so distances and drawing need no special cases at the date line or the poles. */

/** A point on the unit sphere: x towards 0°N 0°E, y towards 0°N 90°E, z towards the North Pole. */
export type Vector = readonly [number, number, number];

/** Mean radius of the Earth. */
export const EARTH_RADIUS_KM = 6371;

const RADIANS = Math.PI / 180;

/** Degrees as radians. */
export const toRadians = (degrees: number): number => degrees * RADIANS;

/** Radians as degrees. */
export const toDegrees = (radians: number): number => radians / RADIANS;

/** The unit vector for a longitude and latitude in degrees. */
export function toVector(lng: number, lat: number): Vector {
  const [lambda, phi] = [toRadians(lng), toRadians(lat)];
  return [Math.cos(phi) * Math.cos(lambda), Math.cos(phi) * Math.sin(lambda), Math.sin(phi)];
}

/** The longitude and latitude, in degrees, of a unit vector. */
export function toLngLat([east, north, up]: Vector): [number, number] {
  return [toDegrees(Math.atan2(north, east)), toDegrees(Math.asin(Math.max(-1, Math.min(1, up))))];
}

/** How closely two vectors point the same way: 1 together, -1 opposite. */
export const dot = (first: Vector, second: Vector): number =>
  first[0] * second[0] + first[1] * second[1] + first[2] * second[2];

/** The vector at right angles to both. */
export const cross = (first: Vector, second: Vector): Vector => [
  first[1] * second[2] - first[2] * second[1],
  first[2] * second[0] - first[0] * second[2],
  first[0] * second[1] - first[1] * second[0],
];

/** The vector scaled to length 1. */
export function normalise(vector: Vector): Vector {
  const length = Math.hypot(...vector);
  return [vector[0] / length, vector[1] / length, vector[2] / length];
}

/** Great-circle distance between two unit vectors. */
export const distanceKm = (first: Vector, second: Vector): number =>
  Math.acos(Math.max(-1, Math.min(1, dot(first, second)))) * EARTH_RADIUS_KM;

/** The unit vectors pointing east and north along the ground at a point. */
export function eastNorth(point: Vector): { east: Vector; north: Vector } {
  const isPole = Math.hypot(point[0], point[1]) < 1e-9;
  const east = isPole ? ([0, 1, 0] as const) : normalise([-point[1], point[0], 0]);
  return { east, north: cross(point, east) };
}

/** The point `share` of the way (0 to 1) from one point to another along the great circle. */
export function between(from: Vector, to: Vector, share: number): Vector {
  const angle = Math.acos(Math.max(-1, Math.min(1, dot(from, to))));
  if (angle < 1e-9) return from;
  const [fromWeight, toWeight] = [Math.sin((1 - share) * angle), Math.sin(share * angle)];
  return normalise([
    from[0] * fromWeight + to[0] * toWeight,
    from[1] * fromWeight + to[1] * toWeight,
    from[2] * fromWeight + to[2] * toWeight,
  ]);
}
