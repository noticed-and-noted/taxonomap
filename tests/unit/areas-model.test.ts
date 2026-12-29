/** Areas' shapes: measuring them, what makes one unusable, and names. */
import {
  areaKm2,
  areaWkt,
  contains,
  cornersOf,
  crossesItself,
  distanceKm,
  nextItemName,
  pathLengthKm,
  ringOf,
  shapeProblem,
  tidyShape,
  type AreaShape,
  type DrawnShape,
} from '~/lib/areas/model';
import type { LngLat } from '~/lib/gbif/params';
import { densityText, lengthText, shapeText, sizeText } from '~/lib/areas/words';

const polygon = (...corners: LngLat[]): AreaShape => ({ kind: 'polygon', corners });
const SQUARE = polygon([0, 0], [1, 0], [1, 1], [0, 1]);
const line = (...corners: LngLat[]): DrawnShape => ({ kind: 'line', corners });
const circle = (centre: LngLat, radiusKm: number): AreaShape => ({ kind: 'circle', centre, radiusKm });

describe('measuring', () => {
  it('finds the distance between places on the globe', () => {
    expect(distanceKm([0, 0], [1, 0])).toBeCloseTo(111.195, 2);
    expect(distanceKm([-0.1276, 51.5072], [2.3522, 48.8566])).toBeCloseTo(343.5, 0);
    expect(distanceKm([179, 0], [-179, 0])).toBeCloseTo(222.39, 1);
  });

  it('measures a degree square, and a line along two of its edges', () => {
    expect(areaKm2(SQUARE)).toBeCloseTo(12_363.7, 0);
    expect(pathLengthKm(cornersOf(SQUARE).slice(0, 3))).toBeCloseTo(222.39, 1);
  });

  it('draws a circle true to its radius away from the equator', () => {
    const shape = circle([10, 60], 25);
    for (const corner of cornersOf(shape)) expect(distanceKm([10, 60], corner)).toBeCloseTo(25, 6);
    const km2 = areaKm2(shape);
    expect(km2 / (Math.PI * 25 ** 2)).toBeGreaterThan(0.99);
    expect(km2 / (Math.PI * 25 ** 2)).toBeLessThan(1.001);
  });

  it('closes the ring, and gives GBIF an anticlockwise outline', () => {
    expect(ringOf(SQUARE)).toHaveLength(5);
    expect(areaWkt(polygon([0, 0], [0, 1], [1, 1], [1, 0]))).toBe('POLYGON((0 0,1 0,1 1,0 1,0 0))');
    expect(areaWkt(polygon([179, 0], [181, 0], [181, 1], [179, 1]))).toMatch(/^MULTIPOLYGON/);
  });
});

describe('shapeProblem', () => {
  it.each([
    [SQUARE, null],
    [circle([0, 50], 10), null],
    [polygon([0, 0], [1, 1]), 'too-few-corners'],
    [polygon([0, 0], [1, 1], [1, 0], [0, 1]), 'crosses-itself'],
    [polygon([-100, 0], [100, 0], [0, 40]), 'too-wide'],
    [polygon([0, 80], [10, 80], [5, 89]), 'near-pole'],
    [polygon([0, 0], [0.0001, 0], [0, 0.0001]), 'too-small'],
    [circle([0, 0], 0.01), 'too-small'],
    [circle([0, 0], 2000), 'too-large'],
    [circle([0, 85], 500), 'near-pole'],
    [line([0, 0], [1, 1]), null],
    [line([0, 0]), 'too-few-places'],
  ] as const)('%#: %o', (shape, problem) => {
    expect(shapeProblem(shape)).toBe(problem);
  });

  it('takes edges that only share a corner as not crossing', () => {
    expect(
      crossesItself([
        [0, 0],
        [2, 0],
        [1, 1],
        [2, 2],
        [0, 2],
      ]),
    ).toBe(false);
  });
});

describe('tidyShape', () => {
  it('rounds corners and drops ones that fall together, the last on the first included', () => {
    const tidy = tidyShape(polygon([0, 0], [1.000001, 0], [1.000002, 0], [1, 1], [0.00001, 0]));
    expect(tidy).toEqual(polygon([0, 0], [1, 0], [1, 1]));
    // A walk may end where it starts.
    expect(tidyShape(line([0, 0], [1, 0], [0, 0]))).toEqual(line([0, 0], [1, 0], [0, 0]));
    expect(tidyShape(circle([1.23456, 2.34567], 3.14159))).toEqual(circle([1.2346, 2.3457], 3.14));
  });
});

it('gives the next free number as a name, areas and lines apart', () => {
  const items = ['Area 1', 'Area 3'].map((name) => ({ name, shape: SQUARE }));
  expect(nextItemName([])).toBe('Area 1');
  expect(nextItemName(items)).toBe('Area 2');
  expect(nextItemName(items, 'line')).toBe('Line 1');
});

it('tells whether a place is inside, whichever turn of the globe it is on', () => {
  const corners = cornersOf(SQUARE);
  expect(contains(corners, [0.5, 0.5])).toBe(true);
  expect(contains(corners, [360.5, 0.5])).toBe(true);
  expect(contains(corners, [1.5, 0.5])).toBe(false);
  expect(contains(corners, [0.5, 1.5])).toBe(false);
});

it('writes sizes in hectares, km² and whole km² as they grow', () => {
  expect(sizeText(0.4213)).toBe('42.1 ha');
  expect(sizeText(12.345)).toBe('12.3 km²');
  expect(sizeText(12_345.6)).toBe('12,346 km²');
  expect(sizeText(794_123)).toBe('794K km²');
  expect(shapeText(circle([0, 0], 10))).toBe('313 km²');
  expect(densityText(0.4213)).toBe('0.421');
});

it('writes lengths in metres, km and whole km as they grow', () => {
  expect(lengthText(0.85)).toBe('850 m');
  expect(lengthText(1204.4)).toBe('1,204 km');
  expect(shapeText(line([0, 0], [0.5, 0]))).toBe('55.6 km');
});
