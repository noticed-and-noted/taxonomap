/** The richness hexes' neighbours and outlines. */
import { cellToLatLng, getPentagons, gridDisk, latLngToCell } from 'h3-js';
import { AROUND, centresOf, neighboursOf, shapesOf } from '~/lib/richness/hexShapes';

const LEVEL = 3;
const LONDON = latLngToCell(51.5, 0, LEVEL);
const CORNER_NUMBERS = 4;

describe('neighboursOf', () => {
  it('lists the cell, its inner ring, then the outer', () => {
    const cells = gridDisk(LONDON, 2);
    const near = neighboursOf(cells);
    const middle = cells.indexOf(LONDON);
    const around = [...near.subarray(middle * AROUND, (middle + 1) * AROUND)];
    expect(around[0]).toBe(middle);
    expect(new Set(around.slice(1, 7).map((place) => cells[place]))).toEqual(
      new Set(gridDisk(LONDON, 1).filter((cell) => cell !== LONDON)),
    );
    expect(new Set(around).size).toBe(AROUND);
  });

  it('leaves gaps for missing cells, and for a pentagon’s shorter rings', () => {
    expect([...neighboursOf([LONDON])]).toEqual([0, ...Array<number>(AROUND - 1).fill(-1)]);
    const pentagon = getPentagons(LEVEL)[0]!;
    const cells = gridDisk(pentagon, 2);
    const around = neighboursOf(cells).subarray(cells.indexOf(pentagon) * AROUND);
    expect(around[5]).toBeGreaterThanOrEqual(0);
    expect(around[6]).toBe(-1);
    expect(around[7]).toBeGreaterThanOrEqual(0);
  });
});

describe('centresOf', () => {
  it('gives latitude then longitude', () => {
    const [lat, lng] = centresOf([LONDON]);
    expect(lat).toBeCloseTo(cellToLatLng(LONDON)[0], 4);
    expect(lng).toBeCloseTo(cellToLatLng(LONDON)[1], 4);
  });
});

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
