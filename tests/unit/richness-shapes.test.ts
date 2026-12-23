/** The richness hexes' outlines. */
import { latLngToCell } from 'h3-js';
import { outlineOf, shapesOf } from '~/lib/richness/hexShapes';

const LEVEL = 3;
const LONDON = latLngToCell(51.5, 0, LEVEL);
const CORNER_NUMBERS = 4;

describe('shapesOf', () => {
  it('fans each hex into six triangles around its centre', () => {
    const { corners, owners, triangles } = shapesOf([LONDON, latLngToCell(48, 2, LEVEL)]);
    expect(corners).toHaveLength(14 * CORNER_NUMBERS);
    expect([...owners]).toEqual([...Array<number>(7).fill(0), ...Array<number>(7).fill(1)]);
    expect([...triangles.slice(0, 6)]).toEqual([0, 1, 2, 0, 2, 3]);
    expect([...triangles.slice(15, 18)]).toEqual([0, 6, 1]);
    expect(triangles).toHaveLength(36);
    expect(corners.slice(0, 2)).toEqual(corners.slice(2, 4));
  });

  it.each([90, -90])('keeps the true shape of the hex over the pole at %i°', (pole) => {
    const { corners } = outlineOf(latLngToCell(pole, 0, LEVEL));
    // Hexagons 120 km wide have no corner further from their middle than this.
    const mostDegrees = 1.5;
    for (const [, mercatorY] of corners) {
      const lat = (Math.atan(Math.sinh((1 - 2 * mercatorY) * Math.PI)) * 180) / Math.PI;
      expect(Math.abs(pole - lat)).toBeLessThan(mostDegrees);
      expect(Math.abs(pole - lat)).toBeGreaterThan(0);
    }
  });

  it('keeps a hex across the antimeridian in one piece', () => {
    const { corners } = shapesOf([latLngToCell(0, 180, 2)]);
    for (let at = 0; at < corners.length; at += CORNER_NUMBERS) {
      expect(Math.abs(corners[at]! - corners[at + 2]!)).toBeLessThan(0.05);
    }
  });
});
