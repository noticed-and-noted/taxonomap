// MapLibre derives its worker URL from import.meta.url, which breaks once
// bundled; ship the self-contained worker as an asset instead.
import mapWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import { answerHexTile, HEX_PROTOCOL } from './hexSource';

export type MapLibre = typeof import('maplibre-gl');

/** Loads MapLibre, pointed at the bundled worker and able to draw our hex tiles. */
export async function loadMapLibre(): Promise<MapLibre> {
  const maplibre = await import('maplibre-gl');
  maplibre.setWorkerUrl(mapWorkerUrl);
  maplibre.addProtocol(HEX_PROTOCOL, answerHexTile);
  return maplibre;
}
