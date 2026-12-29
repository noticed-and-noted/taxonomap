/** Reshaping what is drawn by its handles. */
import type { DrawnShape } from '~/lib/areas/model';
import { handlesOf, movedBy, withHandleAt } from '~/lib/areas/reshape';
import type { LngLat } from '~/lib/gbif/params';

const TRIANGLE: LngLat[] = [
  [0, 0],
  [2, 0],
  [2, 2],
];
const AREA: DrawnShape = { kind: 'polygon', corners: TRIANGLE };
const LINE: DrawnShape = { kind: 'line', corners: TRIANGLE };
const CIRCLE: DrawnShape = { kind: 'circle', centre: [0, 0], radiusKm: 100 };

const around = (count: number): DrawnShape => ({
  kind: 'polygon',
  corners: Array.from({ length: count }, (_unused, index): LngLat => {
    const angle = (index / count) * 2 * Math.PI;
    return [Math.cos(angle), Math.sin(angle)];
  }),
});

it('gives a handle for each corner and the middle of each side, a line having one side fewer', () => {
  const kinds = (shape: DrawnShape) => handlesOf(shape).map(({ kind }) => kind);
  expect(kinds(AREA)).toEqual(['middle', 'middle', 'middle', 'corner', 'corner', 'corner']);
  expect(kinds(LINE)).toEqual(['middle', 'middle', 'corner', 'corner', 'corner']);
  expect(handlesOf(AREA)[2]).toEqual({ kind: 'middle', index: 2, place: [1, 1] });
});

it('leaves out the middles of a detailed outline, and gives a circle one handle on its edge', () => {
  expect(handlesOf(around(30))).toHaveLength(30);
  const [edge, ...others] = handlesOf(CIRCLE);
  expect(others).toEqual([]);
  expect(edge!.place[0]).toBeCloseTo(0.899, 3);
});

it('moves a corner, or makes one of a middle', () => {
  const [middle, , , corner] = handlesOf(AREA);
  expect(withHandleAt(AREA, corner!, [-1, 0])).toMatchObject({
    corners: [
      [-1, 0],
      [2, 0],
      [2, 2],
    ],
  });
  expect(withHandleAt(AREA, middle!, [1, -1])).toMatchObject({
    corners: [
      [0, 0],
      [1, -1],
      [2, 0],
      [2, 2],
    ],
  });
});

it('adds no corner to a shape with as many as it can hold', () => {
  const full = around(60);
  expect(withHandleAt(full, { kind: 'middle', index: 0, place: [1, 0.05] }, [1, 1])).toBe(full);
});

it('resizes a circle by its edge', () => {
  const [edge] = handlesOf(CIRCLE);
  expect(withHandleAt(CIRCLE, edge!, [1, 0])).toMatchObject({ centre: [0, 0], radiusKm: expect.closeTo(111.195, 2) });
});

it('moves the whole shape as far as the pointer went, over the 180° line too', () => {
  expect(movedBy(LINE, [1, 1], [2, 3])).toMatchObject({
    corners: [
      [1, 2],
      [3, 2],
      [3, 4],
    ],
  });
  expect(movedBy(CIRCLE, [179, 0], [-179, 1])).toMatchObject({ centre: [2, 1], radiusKm: 100 });
});
