/** Where the globe's rim is on the canvas, worked out from the projection MapLibre gives its layers. */
import type { Projection } from './dotPass';

type Point = readonly [number, number, number];

/** A circle on the canvas, in its pixels. */
export interface Circle {
  x: number;
  y: number;
  radius: number;
}

/** A point beside the globe's middle, where 1 is its radius, on the canvas. */
function onCanvas(matrix: ArrayLike<number>, point: Point, width: number, height: number) {
  const row = (index: number) =>
    point.reduce((sum, part, axis) => sum + matrix[index + axis * 4]! * part, matrix[index + 12]!);
  const depth = row(3);
  return { x: (row(0) / depth / 2 + 0.5) * width, y: (0.5 - row(1) / depth / 2) * height };
}

/** Any direction at a right angle to another. */
function across([right, up, near]: Point): Point {
  // From the axis it leans on least, so that the result is never close to nothing.
  const [acrossX, acrossY, acrossZ]: Point =
    Math.abs(up) < Math.abs(right) + Math.abs(near) ? [near, 0, -right] : [0, -near, up];
  const length = Math.hypot(acrossX, acrossY, acrossZ);
  return [acrossX / length, acrossY / length, acrossZ / length];
}

/** The globe's rim. MapLibre's clipping plane cuts the globe along it, between the half in view and the half behind. */
export function globeRim({ mainMatrix, clippingPlane }: Projection, width: number, height: number): Circle {
  const [planeX, planeY, planeZ, offset] = clippingPlane as [number, number, number, number];
  const length = Math.hypot(planeX, planeY, planeZ);
  const facing: Point = [planeX / length, planeY / length, planeZ / length];
  const distance = -offset / length;
  const radius = Math.sqrt(Math.max(0, 1 - distance ** 2));
  const side = across(facing);
  const middlePoint = facing.map((part) => part * distance) as unknown as Point;
  const edgePoint = middlePoint.map((part, axis) => part + side[axis]! * radius) as unknown as Point;
  const middle = onCanvas(mainMatrix, middlePoint, width, height);
  const edge = onCanvas(mainMatrix, edgePoint, width, height);
  return { ...middle, radius: Math.hypot(edge.x - middle.x, edge.y - middle.y) };
}
