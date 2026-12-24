/** MapLibre for any map on the page, loaded on first use. */
// MapLibre derives its worker URL from import.meta.url, which breaks once
// bundled; ship the self-contained worker as an asset instead.
import mapWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import { answerHexTile, HEX_PROTOCOL } from './hexSource';

export type MapLibre = typeof import('maplibre-gl');

/** Loads MapLibre, points it at the bundled worker and teaches it the hexes' tiles. */
export async function loadMapLibre(): Promise<MapLibre> {
  const maplibre = await import('maplibre-gl');
  maplibre.setWorkerUrl(mapWorkerUrl);
  maplibre.addProtocol(HEX_PROTOCOL, answerHexTile);
  return maplibre;
}

/** Whether this browser can draw a map: MapLibre 6 renders with WebGL2 only, and throws without it. */
export const hasWebgl2 = (): boolean => Boolean(document.createElement('canvas').getContext('webgl2'));
