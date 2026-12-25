/** Which hexagons a selection takes in, what they are called, how big they are, and the view as GBIF is asked about it. */
import type { DrawnShape } from '~/lib/areas/model';
import type { LngLat } from '~/lib/gbif/params';
import { legEndName, placeName } from '~/lib/gis/naming';
import { boxOf, hexesAtLevel, hexesOf, levelFor, middleOf } from '~/lib/gis/places';
import { scaleBar } from '~/lib/gis/scale';
import { sizeOfHexes } from '~/lib/gis/sizes';
import { boxOutlines, isWholeWorld } from '~/lib/gis/view';
import { hexAt, hexesAround } from '~/lib/richness/hexGrid';

const rectangle = (west: number, south: number, east: number, north: number): DrawnShape => ({
  kind: 'polygon',
  corners: [
    [west, south],
    [east, south],
    [east, north],
    [west, north],
  ],
});
const LINCOLN: LngLat = [-0.54, 53.23];

describe('the hexagons of a shape', () => {
  it('are those whose centres it holds', () => {
    const { hexes, isAround } = hexesOf(rectangle(-10, 45, 10, 55), 3);
    expect(isAround).toBe(false);
    expect(hexes.length).toBeGreaterThan(50);
    expect(hexes).toContainEqual(hexAt([0, 50], 3));
  });

  it('is the one around an area too small to hold a centre', () => {
    const { hexes, isAround } = hexesOf({ kind: 'circle', centre: LINCOLN, radiusKm: 0.1 }, 6);
    expect(isAround).toBe(true);
    expect(hexes).toEqual([hexAt(LINCOLN, 6)]);
    expect(hexesOf({ kind: 'circle', centre: [0, 86], radiusKm: 0.1 }, 6).hexes).toEqual([]);
  });

  it('are the ones a line goes through, in order and once each', () => {
    const corners: LngLat[] = [[-1, 53], LINCOLN, [0.2, 53.4], [0.3, 86]];
    const { hexes } = hexesOf({ kind: 'line', corners: corners.slice(0, 3) }, 6);
    expect(hexes[0]).toEqual(hexAt(corners[0]!, 6));
    expect(hexes.at(-1)).toEqual(hexAt(corners[2]!, 6));
    expect(new Set(hexes.map(({ place }) => place)).size).toBe(hexes.length);
    hexes.slice(1).forEach((hex, index) => expect(hexesAround(hexes[index]!)).toContainEqual(hex));
    // Past the grid's end there are none.
    expect(hexesOf({ kind: 'line', corners }, 3).hexes.length).toBeGreaterThan(3);
  });

  it('are as small as can still be counted', () => {
    expect(levelFor(rectangle(0, 50, 1, 51))).toBe(6);
    expect(levelFor(rectangle(-60, -50, 60, 60))).toBe(2);
    expect(levelFor({ kind: 'line', corners: [[0, 0]] })).toBe(6);
    expect(levelFor(rectangle(-89, -80, 89, 80))).toBe(2);
  });

  it('find their match at another size', () => {
    const picked = hexAt(LINCOLN, 4)!;
    const box = { west: -5, south: 50, east: 5, north: 56 };
    expect(hexesAtLevel([picked], 2, box)).toEqual(new Set([hexAt(LINCOLN, 2)!.place]));
    const smaller = hexesAtLevel([picked], 6, box);
    expect(smaller).toContain(hexAt(LINCOLN, 6)!.place);
    // Two levels finer, so about sixteen times as many.
    expect(smaller.size).toBeGreaterThan(12);
    expect(smaller.size).toBeLessThan(20);
  });
});

it('finds the middle of a shape, on it when the average of its corners is not', () => {
  expect(middleOf(rectangle(0, 0, 2, 4))).toEqual([1, 2]);
  expect(middleOf({ kind: 'circle', centre: [3, 4], radiusKm: 1 })).toEqual([3, 4]);
  expect(
    middleOf({
      kind: 'line',
      corners: [
        [0, 0],
        [2, 2],
      ],
    }),
  ).toEqual([1, 1]);
  const hook: LngLat[] = [
    [0, 0],
    [10, 0],
    [10, 10],
    [9, 10],
    [9, 1],
    [0, 1],
  ];
  expect(middleOf({ kind: 'polygon', corners: hook })).toEqual([0, 0]);
  expect(boxOf(hook)).toEqual({ west: 0, south: 0, east: 10, north: 10 });
});

it('adds up the ground hexagons cover', () => {
  const hex = hexAt(LINCOLN, 6)!;
  const one = sizeOfHexes([hex]);
  expect(one).toBeGreaterThan(50);
  expect(sizeOfHexes([hex, ...hexesAround(hex)]) / one).toBeCloseTo(7, 1);
});

describe('what a place is called', () => {
  const towns = [
    { name: 'Lincoln', place: LINCOLN },
    { name: 'York', place: [-1.08, 53.96] as LngLat },
  ];

  it('is the town it is at, or how far it is from the nearest', () => {
    expect(placeName([-0.55, 53.24], towns)).toBe('Lincoln');
    expect(placeName([-0.54, 53.4], towns)).toBe('19 km N of Lincoln');
    expect(placeName([-0.9, 53.0], towns)).toBe('35 km SW of Lincoln');
    expect(placeName([-1.3, 53.96], towns)).toBe('14 km W of York');
  });

  it('is its coordinates far from any', () => {
    expect(placeName([10, 0], towns)).toMatch(/0.*° N, 10.*° E/);
    expect(placeName(LINCOLN, [])).toMatch(/^53\.2/);
  });
});

it('names the end of a line only at a town', () => {
  const towns = [{ name: 'Lincoln', place: LINCOLN }];
  expect(legEndName(LINCOLN, towns)).toBe('Lincoln');
  expect(legEndName([0, 50], towns)).toBeUndefined();
  expect(legEndName(LINCOLN, [])).toBeUndefined();
});

it('draws the longest round scale that fits', () => {
  expect(scaleBar(1)).toEqual({ km: 100, pixels: 100 });
  expect(scaleBar(0.05)).toEqual({ km: 5, pixels: 100 });
  expect(scaleBar(2)).toEqual({ km: 200, pixels: 100 });
});

it('asks about a wide view in parts, and knows the whole world', () => {
  expect(boxOutlines({ west: 170, south: 0, east: -170, north: 10.004 })).toEqual([expect.stringMatching(/POLYGON/)]);
  expect(boxOutlines({ west: -100, south: 0, east: 100, north: 10 })).toEqual([
    'POLYGON((-100 0,0 0,0 10,-100 10,-100 0))',
    'POLYGON((0 0,100 0,100 10,0 10,0 0))',
  ]);
  expect(isWholeWorld({ west: -180, south: -85, east: 180, north: 85 })).toBe(true);
  expect(isWholeWorld({ west: 170, south: 0, east: -170, north: 10 })).toBe(false);
});
