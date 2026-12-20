/** Moving the map to the device's location, from the map's locate button and the phone bottom bar's. */
import { $mapView } from './explorer';
import { $flyTo } from './map-messages';

/** How close a press of a locate button zooms in, at least: a town and its surroundings. */
const LOCATE_ZOOM = 10;

/**
 * Fly to a location, zooming in to a town's scale unless the map is already closer.
 * @param lng The longitude.
 * @param lat The latitude.
 */
export function flyToLocation(lng: number, lat: number) {
  $flyTo.set({ kind: 'point', lng, lat, zoom: Math.max($mapView.get().zoom, LOCATE_ZOOM) });
}
