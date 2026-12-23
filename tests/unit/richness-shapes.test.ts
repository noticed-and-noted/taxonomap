/** The richness hexes' outlines. */
import { latLngToCell } from 'h3-js';
import { shapesOf } from '~/lib/richness/hexShapes';

const LEVEL = 3;
const LONDON = latLngToCell(51.5, 0, LEVEL);
const CORNER_NUMBERS = 4;

describe('shapesOf', () => {
  it('fans each hex into four triangles', () => {
    const { corners, owners, triangles } = shapesOf([LONDON, latLngToCell(48, 2, LEVEL)]);
    expect(corners).toHaveLength(12 * CORNER_NUMBERS);
    expect([...owners]).toEqual([...Array<number>(6).fill(0), ...Array<number>(6).fill(1)]);
    expect([...triangles.slice(0, 6)]).toEqual([0, 1, 2, 0, 2, 3]);
    expect(triangles).toHaveLength(24);
  });

  it('keeps a hex across the antimeridian in one piece', () => {
    const { corners } = shapesOf([latLngToCell(0, 180, 2)]);
    for (let at = 0; at < corners.length; at += CORNER_NUMBERS) {
      expect(Math.abs(corners[at]! - corners[at + 2]!)).toBeLessThan(0.05);
    }
  });
});
