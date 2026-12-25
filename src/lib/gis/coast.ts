/** The coastline GIS mode can draw over its hexagons. */
import coastUrl from '~/data/gis/coast.bin?url';
import { decodeLines } from './coastLines';
import { loadPacked } from './packed';

/**
 * Loads the coastline.
 * @throws Error when it can't be loaded.
 */
export async function loadCoast(): Promise<GeoJSON.MultiLineString> {
  return { type: 'MultiLineString', coordinates: decodeLines(await loadPacked(coastUrl)) };
}
