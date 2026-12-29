/** Explore's hexagon grid as numbers. The hexagons checked against are ones GBIF's own map tiles drew. */
import { HEX_LEVELS, type HexLevel } from '~/lib/richness/groupMaps';
import {
  hexAt,
  hexesAround,
  hexesIn,
  hexesOfLevel,
  hexWidthKm,
  outlineOf,
  ringNear,
  tileOf,
  tileSize,
  tilesOfLevel,
  tilesIn,
  type GridHex,
  type MercatorPoint,
} from '~/lib/richness/hexGrid';
import { ringAreaKm2 } from '~/lib/map/ringArea';
import { shapesOf } from '~/lib/richness/hexShapes';

const TILE_UNITS = 4096;
/** A hexagon in GBIF's tile 4/7/5 with `hexPerTile=28`, in the tile's own units. */
const GBIF_HEX = [
  [4614, 2761],
  [4567, 2842],
  [4473, 2842],
  [4426, 2761],
  [4473, 2679],
  [4567, 2679],
] as const;
const GBIF_TILE = { x: 7, y: 5, level: 4 } as const;

const toLngLat = ([across, down]: MercatorPoint): [number, number] => [
  across * 360 - 180,
  (Math.atan(Math.sinh((1 - 2 * down) * Math.PI)) * 180) / Math.PI,
];

/** Points all over the world, the same each time. */
const POINTS = Array.from({ length: 400 }, (_unused, index): [number, number] => [
  ((index * 137.508) % 360) - 180,
  ((index * 61.803) % 169) - 84.5,
]);

const distance = (from: MercatorPoint, to: MercatorPoint) => {
  const across = Math.abs(from[0] - to[0]);
  return Math.hypot(Math.min(across, 1 - across), from[1] - to[1]);
};

function centreOf(hex: GridHex): MercatorPoint {
  return outlineOf(hex).centre;
}

describe('hexAt', () => {
  it('finds the hexagon GBIF draws there', () => {
    const { x: tileX, y: tileY, level } = GBIF_TILE;
    const expected = GBIF_HEX.map(([across, down]): MercatorPoint => [
      (tileX + across / TILE_UNITS) / 2 ** level,
      (tileY + down / TILE_UNITS) / 2 ** level,
    ]);
    const middle: MercatorPoint = [(expected[0]![0] + expected[3]![0]) / 2, expected[0]![1]];
    const { corners } = outlineOf(hexAt(toLngLat(middle), level)!);
    corners.forEach((corner, index) =>
      expect(distance(corner, expected[index]!)).toBeLessThan(1 / TILE_UNITS / 2 ** level),
    );
  });

  it.each(HEX_LEVELS)('is the nearest one to any point at level %i', (level) => {
    for (const point of POINTS) {
      const hex = hexAt(point, level)!;
      const radians = (point[1] * Math.PI) / 180;
      const place: MercatorPoint = [(point[0] + 180) / 360, (1 - Math.asinh(Math.tan(radians)) / Math.PI) / 2];
      const own = distance(centreOf(hex), place);
      const others = hexesAround(hex).map((other) => distance(centreOf(other), place));
      expect(own).toBeLessThanOrEqual(Math.min(...others) + 1e-9);
      expect(Math.floor(hex.place / tileSize(level))).toBe(tileOf(hex));
    }
  });

  it('is the same on every copy of the world, and none past the grid’s ends', () => {
    expect(hexAt([359.5, 20], 5)).toEqual(hexAt([-0.5, 20], 5));
    expect(hexAt([180, 20], 5)).toEqual(hexAt([-180, 20], 5));
    expect([86, -90].map((lat) => hexAt([0, lat], 3))).toEqual([undefined, undefined]);
  });
});

describe('hexesAround', () => {
  it.each([
    ['in a low column', [-1.5, 52.5], 6],
    ['in the column beside it', [-0.7, 52.5], 6],
    ['across the antimeridian', [180, 10], 6],
    ['at the top of the grid', [0, 85], 3],
  ] as const)('finds those that share a side, %s', (_where, [lng, lat], least) => {
    const hex = hexAt([lng, lat], 5)!;
    const around = hexesAround(hex);
    expect(around.length).toBeGreaterThanOrEqual(least);
    expect(new Set(around.map(({ place }) => place)).size).toBe(around.length);
    for (const other of around) expect(hexesAround(other)).toContainEqual(hex);
  });
});

describe('outlines', () => {
  it('stop where Explore’s do', () => {
    const lats = ringNear(hexAt([0, 85], 4)!, 0).map(([, lat]) => lat);
    expect(Math.max(...lats)).toBeCloseTo(85, 6);
  });

  it('stay on the copy of the world asked for, and are closed', () => {
    const hex = hexAt([0, 51.5], 5)!;
    const ring = ringNear(hex, 360);
    expect(ring[0]).toEqual(ring.at(-1));
    expect(ring.every(([lng]) => lng > 300)).toBe(true);
  });

  it('are as wide as said, and narrower towards the poles', () => {
    expect(hexWidthKm(6, 0)).toBeCloseTo(24.9, 1);
    expect(hexWidthKm(6, 60)).toBeCloseTo(hexWidthKm(6, 0) / 2);
    const width = hexWidthKm(6, 52);
    const area = ringAreaKm2(ringNear(hexAt([0, 52], 6)!, 0));
    expect(area / ((width * width * Math.sqrt(3)) / 2)).toBeCloseTo(1, 1);
  });
});

describe('tilesIn', () => {
  const inView = { west: -8, south: 49, east: 3, north: 60 };

  it('is the whole world for large hexagons', () => {
    expect(tilesIn(inView, 4)).toEqual([0]);
  });

  it.each([5, 6] as const)('has the tile of every hexagon in view at level %i', (level) => {
    const tiles = tilesIn(inView, level);
    expect(tiles.length).toBeLessThan(7);
    const held = [inView.west, 0, inView.east].flatMap((lng) =>
      [inView.south, 55, inView.north].map((lat) => tileOf(hexAt([lng, lat], level)!)),
    );
    expect(new Set(tiles).isSupersetOf(new Set(held))).toBe(true);
    expect(tiles).toEqual(tiles.toSorted((left, right) => left - right));
  });

  it('crosses the antimeridian the short way, and copes with the whole globe', () => {
    expect(tilesIn({ west: 175, south: -20, east: -175, north: -10 }, 5).length).toBeLessThan(5);
    const all = tilesIn({ west: -180, south: -90, east: 180, north: 90 }, 6);
    expect(all).toHaveLength(16 * 17);
  });
});

describe('shapesOf', () => {
  const LEVEL: HexLevel = 3;
  const placeAt = (lng: number, lat: number) => hexAt([lng, lat], LEVEL)!.place;

  it('fans each hexagon into six triangles around its centre', () => {
    const { corners, owners, triangles } = shapesOf(Uint32Array.of(placeAt(0, 51.5), placeAt(9, 48)), LEVEL);
    expect(corners).toHaveLength(14 * 4);
    expect([...owners]).toEqual([...Array<number>(7).fill(0), ...Array<number>(7).fill(1)]);
    expect([...triangles.slice(0, 6)]).toEqual([0, 1, 2, 0, 2, 3]);
    expect([...triangles.slice(15, 21)]).toEqual([0, 6, 1, 7, 8, 9]);
    expect(corners.slice(0, 2)).toEqual(corners.slice(2, 4));
  });
});

it('lists every hexagon of a level once, all within its tiles', () => {
  const places = hexesOfLevel(2).map(({ place }) => place);
  expect(new Set(places).size).toBe(places.length);
  expect(Math.max(...places)).toBeLessThan(tilesOfLevel(2) * tileSize(2));
});

it('finds the hexagons in a rectangle, over the antimeridian too', () => {
  const across = hexesIn({ west: 170, south: 50, east: -170, north: 60 }, 3);
  expect(across).toContainEqual(hexAt([179.9, 55], 3));
  expect(across).toHaveLength(hexesIn({ west: 170, south: 50, east: 190, north: 60 }, 3).length);
});
