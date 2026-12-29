/** The zoom the dots go by, for their tiles and their size. */
import type { Map as MlMap } from 'maplibre-gl';
import { globeDotZoom } from './dotScale';

/** A map's zoom for its dots: its own, evened out by latitude. */
export function dotZoomOf(map: Pick<MlMap, 'getZoom' | 'getCenter' | 'getContainer'>): number {
  const zoom = map.getZoom();
  const { clientWidth: width, clientHeight: height } = map.getContainer();
  return globeDotZoom({ lat: map.getCenter().lat, zoom, width, height });
}
