const EARTH_RADIUS_KM = 6371.0088;

const toRadians = (degrees: number) => (degrees * Math.PI) / 180;

/**
 * Area on the sphere enclosed by a lng/lat ring, in km², whichever way it winds.
 * Uses the spherical excess formula (Chamberlain and Duquette), the same as turf's area.
 */
export function ringAreaKm2(ring: readonly (readonly [number, number])[]): number {
  let excess = 0;
  ring.forEach(([lng, lat], index) => {
    const [nextLng, nextLat] = ring[(index + 1) % ring.length]!;
    excess += toRadians(nextLng - lng) * (2 + Math.sin(toRadians(lat)) + Math.sin(toRadians(nextLat)));
  });
  return Math.abs((excess * EARTH_RADIUS_KM * EARTH_RADIUS_KM) / 2);
}
