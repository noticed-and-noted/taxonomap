/** The tiles the map page preloads must be the very URLs the map asks for, or they are downloaded twice. */
import { hexTileUrl } from '~/lib/gbif';
import { firstTileUrls } from '~/lib/map/firstRequests';
import { gridLevel, HEX_PER_TILE } from '~/lib/map/occGrid';
import { DEFAULT_VIEW } from '~/stores/explorer';

describe('firstTileUrls', () => {
  it('covers the world at the opening view’s grid level, whatever the window', () => {
    const sizes = [
      [360, 640],
      [1280, 800],
      [3840, 2160],
    ] as const;
    const levels = sizes.map(([width, height]) => gridLevel(DEFAULT_VIEW.zoom, DEFAULT_VIEW.lat, width, height));
    expect(levels).toEqual([1, 1, 1]);

    const urls = firstTileUrls();
    expect(new Set(urls).size).toBe(4);
    expect(urls).toContain(hexTileUrl({}, HEX_PER_TILE, 1, { x: 1, y: 0 }));
  });
});
