/** The zoom the dots go by, for their tiles and their size. */
import type { Map as MlMap } from 'maplibre-gl';
import { isMapFlat } from '~/stores/map-shape';
import { globeDotZoom } from './dotScale';

/** A map's zoom for its dots: its own when flat, and evened out by latitude on a globe. */
export function dotZoomOf(map: Pick<MlMap, 'getZoom' | 'getCenter' | 'getContainer'>): number {
  const zoom = map.getZoom();
  if (isMapFlat()) return zoom;
  const { clientWidth: width, clientHeight: height } = map.getContainer();
  return globeDotZoom({ lat: map.getCenter().lat, zoom, width, height });
}
