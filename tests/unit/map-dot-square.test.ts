/** The square of the map a dot stands for: its outline for GBIF, and its middle for the URL. */
import { dotSquare, type DotPoint } from '~/lib/map/dotSquare';

const PLACE: DotPoint = [-1.7138671875, 52.596374659467045, 7];

type Corner = [number, number];

/** The square's sides, in degrees. */
function sidesOf([lng, lat, zoom]: DotPoint) {
  const [[west, north], , [east, south]] = dotSquare([lng, lat, zoom]).geometry.ring as [Corner, Corner, Corner];
  return { west, north, east, south };
}

it('outlines the 1 in 256 of a tile a shared dot stands for', () => {
  const { west, north, east, south } = sidesOf(PLACE);
  expect(east - west).toBeCloseTo(360 / 2 ** 15, 9);
  expect(west).toBeCloseTo(PLACE[0], 7);
  expect(north).toBeCloseTo(PLACE[1], 7);
  expect(south).toBeLessThan(north);
});

it('outlines one place close in', () => {
  const { west, east } = sidesOf([-0.17234265804290771, 51.50654214430685, 12]);
  expect(east - west).toBeCloseTo(360 / 2 ** 26, 9);
});

it('gives the same square back from the point in the URL', () => {
  for (const zoom of [0, 7, 11, 12]) {
    const { point, geometry } = dotSquare([PLACE[0], PLACE[1], zoom], 40);
    expect(dotSquare(point, 40)).toEqual({ point, geometry });
    expect(geometry.tileTotal).toBe(40);
    expect(geometry.wkt).toMatch(/^POLYGON\(\(/);
  }
});
