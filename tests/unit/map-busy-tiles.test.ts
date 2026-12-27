/** The busiest dots read out of baked tiles, for the HDR glow. */
import { fromVectorTileJs, GeoJSONWrapper } from '@maplibre/vt-pbf';
import { createBusyTiles, readBusyDots } from '~/lib/map/busyTiles';

const answer = vi.hoisted(() => vi.fn());
vi.mock('~/lib/map/dotTiles', async (original) => ({ ...(await original<object>()), answerDotTile: answer }));

const EXTENT = 256;

/** A zoom 5 tile, whose last colour starts at 20,000 records, and whose brighter glows start at 100,000 and 500,000. */
function tileOf(dots: { total: number; geometry: [number, number][] }[]): ArrayBuffer {
  const features = dots.map(({ total, geometry }) => ({ type: 1 as const, geometry, tags: { total, zoom: 5 } }));
  const layer = new GeoJSONWrapper(features, { version: 2, extent: EXTENT });
  layer.name = 'dots';
  return Uint8Array.from(fromVectorTileJs({ layers: { dots: layer } })).buffer;
}

const TILE = tileOf([
  { total: 600_000, geometry: [[128, 64]] },
  { total: 19_999, geometry: [[1, 1]] },
  {
    total: 20_000,
    geometry: [
      [0, 0],
      [2, 4],
    ],
  },
]);

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

function setUp() {
  const drop = vi.fn();
  const onLoad = vi.fn();
  const tiles = createBusyTiles({ name: 'birds', share: 1 }, { keep: (dots) => dots.length, drop, onLoad });
  return { tiles, drop, onLoad };
}

beforeEach(() => {
  answer.mockReset();
  answer.mockResolvedValue({ data: TILE });
});

it('takes only the busy dots, in MapLibre’s units, the busiest last', () => {
  expect([...readBusyDots(TILE, 5, 1)]).toEqual([0, 0, 0, 64, 128, 0, 4096, 2048, 2]);
  expect(readBusyDots(new ArrayBuffer(0), 5, 1)).toHaveLength(0);
});

it('reads each tile once', async () => {
  const { tiles, onLoad } = setUp();
  const tile = { z: 5, x: 15, y: 10 };
  expect(tiles.get(tile)).toBeUndefined();
  tiles.load(tile);
  tiles.load(tile);
  await settle();
  tiles.load(tile);
  expect(answer.mock.calls).toEqual([[{ url: 'dots://birds/5/15/10' }]]);
  expect(onLoad).toHaveBeenCalledOnce();
  expect(tiles.get(tile)).toBe(9);
});

it('asks again for a tile that failed', async () => {
  const { tiles, onLoad } = setUp();
  answer.mockRejectedValueOnce(new Error('offline'));
  tiles.load({ z: 5, x: 1, y: 1 });
  await settle();
  expect(onLoad).not.toHaveBeenCalled();
  tiles.load({ z: 5, x: 1, y: 1 });
  await settle();
  expect(onLoad).toHaveBeenCalledOnce();
});

it('lets go of the tile used longest ago', async () => {
  const { tiles, drop } = setUp();
  for (let column = 0; column < 512; column++) tiles.load({ z: 9, x: column, y: 0 });
  await settle();
  tiles.get({ z: 9, x: 0, y: 0 });
  tiles.load({ z: 9, x: 0, y: 1 });
  await settle();
  expect(drop).toHaveBeenCalledOnce();
  expect(tiles.get({ z: 9, x: 0, y: 0 })).toBeDefined();
  expect(tiles.get({ z: 9, x: 1, y: 0 })).toBeUndefined();
});
