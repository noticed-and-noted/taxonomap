/**
 * Place search, called as you type (debounced, see usePlaceSearch). The
 * provider is configurable (PUBLIC_GEOCODER = photon | nominatim,
 * PUBLIC_GEOCODER_URL). Nominatim's public server forbids autocomplete, so
 * use nominatim only with your own instance.
 */
import { env } from '~/lib/env';

export interface Place {
  name: string;
  detail?: string;
  lng: number;
  lat: number;
  /** [west, south, east, north] when the provider returns one. */
  bbox?: [number, number, number, number];
}

const PROVIDER = (env['PUBLIC_GEOCODER'] || 'photon') as 'nominatim' | 'photon';
const BASE =
  env['PUBLIC_GEOCODER_URL'] ||
  (PROVIDER === 'photon' ? 'https://photon.komoot.io/api/' : 'https://nominatim.openstreetmap.org/search');

interface NominatimHit {
  display_name: string;
  name?: string;
  lat: string;
  lon: string;
  boundingbox?: [string, string, string, string];
}

interface PhotonFeature {
  geometry: { coordinates: [number, number] };
  properties: { name?: string; country?: string; state?: string; extent?: [number, number, number, number] };
}

/** A Photon feature as a place, named by the search text when it has no name of its own. */
function placeOf({ geometry, properties }: PhotonFeature, query: string): Place {
  const [lng, lat] = geometry.coordinates;
  const { name, state, country, extent } = properties;
  return {
    name: name ?? query,
    ...((state || country) && { detail: [state, country].filter(Boolean).join(', ') }),
    lng,
    lat,
    // Photon extent is [minLon, maxLat, maxLon, minLat].
    ...(extent && { bbox: [extent[0], extent[3], extent[2], extent[1]] as [number, number, number, number] }),
  };
}

/** Places of one name this close, in degrees, are one place listed twice: a city and the county of its name, say. */
const SAME_PLACE_DEGREES = 0.5;

/** Whether two places would read the same in a list and are in the same spot. */
function isSamePlace(first: Place, second: Place): boolean {
  return (
    first.name === second.name &&
    first.detail === second.detail &&
    Math.abs(first.lng - second.lng) < SAME_PLACE_DEGREES &&
    Math.abs(first.lat - second.lat) < SAME_PLACE_DEGREES
  );
}

/** The places without repeats, keeping the first (best match) of each. */
function withoutRepeats(places: Place[]): Place[] {
  return places.filter((place, index) => places.findIndex((earlier) => isSamePlace(earlier, place)) === index);
}

/**
 * Places matching a search text.
 * @param text What the user typed; blank returns no places.
 * @throws Error when the geocoder answers with a failure status.
 */
export async function searchPlaces(text: string, signal?: AbortSignal): Promise<Place[]> {
  const query = text.trim();
  if (!query) return [];
  if (PROVIDER === 'photon') {
    const response = await fetch(`${BASE}?q=${encodeURIComponent(query)}&limit=10&lang=en`, signal ? { signal } : {});
    if (!response.ok) throw new Error(`geocoder ${response.status}`);
    const data = (await response.json()) as { features: PhotonFeature[] };
    return withoutRepeats(data.features.map((feature) => placeOf(feature, query)));
  }
  const response = await fetch(`${BASE}?q=${encodeURIComponent(query)}&format=jsonv2&limit=10&accept-language=en`, {
    ...(signal && { signal }),
  });
  if (!response.ok) throw new Error(`geocoder ${response.status}`);
  const data = (await response.json()) as NominatimHit[];
  return data.map((hit) => {
    const [south, north, west, east] = (hit.boundingbox ?? []).map(Number);
    const parts = hit.display_name.split(', ');
    return {
      name: hit.name || parts[0] || query,
      detail: parts.slice(1).join(', '),
      lng: Number(hit.lon),
      lat: Number(hit.lat),
      ...([south, north, west, east].every((value) => Number.isFinite(value)) && {
        bbox: [west, south, east, north] as [number, number, number, number],
      }),
    };
  });
}
