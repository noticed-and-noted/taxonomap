/**
 * What the map asks for first when it opens with nothing in its URL. The map page names these in its HTML
 * (`MapHeadStart.astro`), so the browser fetches them beside the scripts rather than once MapLibre is running.
 */
import { hexTileUrl } from '~/lib/gbif';
import { DEFAULT_VIEW } from '~/stores/explorer';
import { gridLevel, HEX_PER_TILE } from './occGrid';

/** The grid level depends on the window only near the poles, so any size gives the opening view's. */
const ANY_WINDOW = { width: 1280, height: 800 };

/** The unfiltered hex tiles of the opening view, which takes in the whole world at its grid level. */
export function firstTileUrls(): string[] {
  const level = gridLevel(DEFAULT_VIEW.zoom, DEFAULT_VIEW.lat, ANY_WINDOW.width, ANY_WINDOW.height);
  const columns = [...Array(2 ** level).keys()];
  return columns.flatMap((column) => columns.map((row) => hexTileUrl({}, HEX_PER_TILE, level, { x: column, y: row })));
}
