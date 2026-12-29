/** Every dot read out of baked tiles for the HDR mode, and how many are kept. */
import { VectorTile } from '@mapbox/vector-tile';
import { fromVectorTileJs, GeoJSONWrapper } from '@maplibre/vt-pbf';
import { PbfReader } from 'pbf';
import { readDots, worldDots } from '~/lib/map/hdr/readDots';
import { createHdrTiles } from '~/lib/map/hdr/tiles';

const answer = vi.hoisted(() => vi.fn());
const decode = vi.hoisted(() => vi.fn());
vi.mock('~/lib/map/dotTiles', async (original) => ({ ...(await original<object>()), answerDotTile: answer }));
vi.mock('~/lib/map/hexDecoder', () => ({ decodeDotTile: decode }));

const EXTENT = 256;

function tileOf(name: string, dots: { total: number; geometry: [number, number][] }[]): VectorTile {
  const features = dots.map(({ total, geometry }) => ({ type: 1 as const, geometry, tags: { total } }));
  const layer = new GeoJSONWrapper(features, { version: 2, extent: EXTENT });
  layer.name = name;
  return new VectorTile(new PbfReader(fromVectorTileJs({ layers: { [name]: layer } })));
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

function setUp() {
  const drop = vi.fn();
  const onLoad = vi.fn();
  const tiles = createHdrTiles('birds', { keep: (dots) => dots.length, drop, onLoad });
  const loadRow = async (count: number) => {
    for (let column = 0; column < count; column++) tiles.load({ z: 9, x: column, y: 0 });
    await settle();
  };
  return { tiles, drop, onLoad, loadRow };
}

const TILE = { z: 5, x: 15, y: 10 };

beforeEach(() => {
  answer.mockReset().mockResolvedValue({ data: new ArrayBuffer(8) });
  decode.mockReset().mockResolvedValue(new Float32Array(9));
});

it('reads every dot in MapLibre’s units, the busiest last', () => {
  const tile = tileOf('dots', [
    { total: 8, geometry: [[128, 64]] },
    {
      total: 1,
      geometry: [
        [0, 0],
        [2, 4],
      ],
    },
  ]);
  expect([...readDots(tile)]).toEqual([0, 0, 0, 64, 128, 0, 4096, 2048, 3]);
  expect(readDots(tileOf('others', []))).toHaveLength(0);
});

it('places the dots near the poles past the ends of the world’s tile', () => {
  const [across, down, size] = worldDots([[0, 88, 4]]);
  expect([across, size]).toEqual([4096, 2]);
  expect(down).toBeLessThan(0);
  const pole = worldDots([[180, -90, 1]]);
  expect(pole[1]).toBeGreaterThan(8192);
  expect(Number.isFinite(pole[1])).toBe(true);
});

it('reads each tile once', async () => {
  const { tiles, onLoad } = setUp();
  expect(tiles.get(TILE)).toBeUndefined();
  tiles.load(TILE);
  tiles.load(TILE);
  await settle();
  tiles.load(TILE);
  expect(answer.mock.calls).toEqual([[{ url: 'dots://birds/5/15/10' }]]);
  expect(onLoad).toHaveBeenCalledOnce();
  expect(tiles.get(TILE)).toBe(9);
});

it('keeps a tile with no dots as an empty one', async () => {
  const { tiles } = setUp();
  answer.mockResolvedValue({ data: new ArrayBuffer(0) });
  tiles.load(TILE);
  await settle();
  expect(tiles.get(TILE)).toBe(0);
  expect(decode).not.toHaveBeenCalled();
});

it('asks again for a tile that failed', async () => {
  const { tiles, onLoad } = setUp();
  answer.mockRejectedValueOnce(new Error('offline'));
  tiles.load(TILE);
  await settle();
  expect(onLoad).not.toHaveBeenCalled();
  tiles.load(TILE);
  await settle();
  expect(onLoad).toHaveBeenCalledOnce();
});

it('lets go of the tiles used longest ago once there are too many dots, but not of those on screen', async () => {
  const { tiles, drop, loadRow } = setUp();
  tiles.trim(0);
  decode.mockResolvedValue({ length: 3 * 1_600_000 });
  await loadRow(3);
  tiles.get({ z: 9, x: 0, y: 0 });
  tiles.trim(3);
  expect(drop).not.toHaveBeenCalled();
  tiles.trim(1);
  expect(drop).toHaveBeenCalledTimes(2);
  expect(tiles.get({ z: 9, x: 0, y: 0 })).toBeDefined();
  expect(tiles.get({ z: 9, x: 1, y: 0 })).toBeUndefined();
});

it('lets go of every tile, and of one still on its way', async () => {
  const { tiles, drop, onLoad, loadRow } = setUp();
  await loadRow(2);
  tiles.load(TILE);
  tiles.clear();
  await settle();
  expect(drop).toHaveBeenCalledTimes(2);
  expect(onLoad).toHaveBeenCalledTimes(2);
  expect(tiles.get(TILE)).toBeUndefined();
});
