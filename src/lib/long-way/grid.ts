/**
 * The game's board: the globe cut into 5,762 cells about 300 km across, all hexagons but for the 12 pentagons any such
 * cut needs. An icosahedron's faces are split into small triangles; each corner is a cell's centre, and the middles of
 * the triangles around it are the cell's corners. It is worked out the same way every time, so a cell's number means
 * the same place in the baked data, a saved game and a shared link. Changing it breaks all three.
 */
import { cross, distanceKm, dot, normalise, toLngLat, toVector, type Vector } from './vectors';

export interface Cell {
  index: number;
  centre: Vector;
  lng: number;
  lat: number;
  /** Corners in order around the cell. */
  corners: Vector[];
  /** The cells sharing an edge. */
  neighbours: number[];
}

/** Small triangles along each edge of the icosahedron. */
const SPLITS = 24;
/** Digits kept when matching corners that two faces share. */
const KEY_DIGITS = 6;
/** Latitude of the icosahedron's two middle rings of corners. */
const RING_LATITUDE = 26.56505;
const RING_SIZE = 5;
const RING_STEP = 360 / RING_SIZE;

type Triangle = readonly [number, number, number];

/** The icosahedron, standing on a corner: its 12 corners and 20 faces. */
function icosahedron(): { corners: Vector[]; faces: Triangle[] } {
  const ring = (lat: number, turn: number) =>
    Array.from({ length: RING_SIZE }, (_item, index) => toVector(index * RING_STEP + turn, lat));
  const corners = [
    toVector(0, 90),
    ...ring(RING_LATITUDE, 0),
    ...ring(-RING_LATITUDE, RING_STEP / 2),
    toVector(0, -90),
  ];
  const faces = Array.from({ length: RING_SIZE }, (_item, index): Triangle[] => {
    const next = (index + 1) % RING_SIZE;
    const [upper, upperNext, lower, lowerNext] = [1 + index, 1 + next, 6 + index, 6 + next];
    return [
      [0, upper, upperNext],
      [upper, lower, upperNext],
      [upperNext, lower, lowerNext],
      [11, lowerNext, lower],
    ];
  }).flat();
  return { corners, faces };
}

/** Collects points, giving the same number to the same place. */
function createPoints() {
  const points: Vector[] = [];
  const known = new Map<string, number>();
  const add = (point: Vector): number => {
    // Adding 0 turns -0 into 0, which would otherwise read as another place.
    const key = point.map((part) => (Number(part.toFixed(KEY_DIGITS)) + 0).toString()).join();
    const found = known.get(key);
    if (found !== undefined) return found;
    known.set(key, points.length);
    return points.push(point) - 1;
  };
  return { points, add };
}

/** Eases a share along an edge, so cells near a face's middle aren't larger than those at its corners. */
const evenly = (share: number) => Math.tan((share - 0.5) * FACE_ANGLE) / (2 * Math.tan(FACE_ANGLE / 2)) + 0.5;
/** The angle an icosahedron's edge covers, seen from the middle. */
const FACE_ANGLE = 1.10714872;

/** The point on the globe at whole steps from a face's three corners. */
function facePoint([first, second, third]: readonly [Vector, Vector, Vector], steps: Triangle): Vector {
  const [near, along, across] = steps.map((step) => evenly(step / SPLITS)) as [number, number, number];
  return normalise([
    first[0] * near + second[0] * along + third[0] * across,
    first[1] * near + second[1] * along + third[1] * across,
    first[2] * near + second[2] * along + third[2] * across,
  ]);
}

/** One face's small triangles, as steps along it and across it: those pointing up, then those between them. */
function faceTriangles(): (readonly [number, number])[][] {
  const places = Array.from({ length: SPLITS }, (_item, along) =>
    Array.from({ length: SPLITS - along }, (_place, across) => [along, across] as const),
  ).flat();
  const upward = places.map(([along, across]) => [
    [along, across] as const,
    [along + 1, across] as const,
    [along, across + 1] as const,
  ]);
  const between = places
    .filter(([along, across]) => along + across < SPLITS - 1)
    .map(([along, across]) => [
      [along + 1, across] as const,
      [along + 1, across + 1] as const,
      [along, across + 1] as const,
    ]);
  return [...upward, ...between];
}

/** Every small triangle, by the numbers of its corner points. */
function smallTriangles(): { points: Vector[]; triangles: number[][] } {
  const { corners, faces } = icosahedron();
  const { points, add } = createPoints();
  const pattern = faceTriangles();
  const triangles = faces.flatMap((face) => {
    const ends = face.map((corner) => corners[corner]!) as [Vector, Vector, Vector];
    return pattern.map((places) =>
      places.map(([along, across]) => add(facePoint(ends, [SPLITS - along - across, along, across]))),
    );
  });
  return { points, triangles };
}

const middleOf = (corners: readonly Vector[]): Vector =>
  normalise([0, 1, 2].map((axis) => corners.reduce((sum, corner) => sum + corner[axis]!, 0)) as unknown as Vector);

/** Sorts points into order around a centre. */
function aroundCentre(centre: Vector, corners: Vector[]): Vector[] {
  const start = corners[0]!;
  const side = cross(centre, start);
  const reference = cross(side, centre);
  const angle = (corner: Vector) => Math.atan2(dot(corner, side), dot(corner, reference));
  return corners.toSorted((left, right) => angle(left) - angle(right));
}

/** Works out the whole board. */
function buildGrid(): Cell[] {
  const { points, triangles } = smallTriangles();
  const corners: Vector[][] = points.map(() => []);
  const neighbours = points.map(() => new Set<number>());
  for (const triangle of triangles) {
    const middle = middleOf(triangle.map((point) => points[point]!));
    for (const point of triangle) {
      corners[point]!.push(middle);
      triangle.filter((other) => other !== point).forEach((other) => neighbours[point]!.add(other));
    }
  }
  return points.map((centre, index) => {
    const [lng, lat] = toLngLat(centre);
    return {
      index,
      centre,
      lng,
      lat,
      corners: aroundCentre(centre, corners[index]!),
      neighbours: [...neighbours[index]!],
    };
  });
}

let cells: Cell[] | undefined;

/** The board's cells, worked out on first use. */
export function grid(): readonly Cell[] {
  cells ??= buildGrid();
  return cells;
}

/** The cell a point is in: the one with the nearest centre, walking towards it from cell to cell. */
export function cellAt(point: Vector, start = 0): Cell {
  const board = grid();
  let current = board[start]!;
  for (;;) {
    const closest = current.neighbours
      .map((index) => board[index]!)
      .reduce((best, cell) => (dot(cell.centre, point) > dot(best.centre, point) ? cell : best), current);
    if (closest === current) return current;
    current = closest;
  }
}

/** Great-circle distance between two cells' centres. */
export const cellDistanceKm = (from: number, to: number): number =>
  distanceKm(grid()[from]!.centre, grid()[to]!.centre);

/** The cells within so many steps of a cell, itself included. */
export function cellsWithin(start: number, steps: number): Set<number> {
  const found = new Set([start]);
  let edge = [start];
  for (let step = 0; step < steps; step++) {
    edge = edge.flatMap((index) => grid()[index]!.neighbours).filter((index) => !found.has(index));
    for (const index of edge) found.add(index);
    edge = [...new Set(edge)];
  }
  return found;
}
