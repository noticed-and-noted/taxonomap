/** Turns a traced SVG into one light path: curves flattened, needless points dropped, scaled to 100 tall. */

type Point = [x: number, y: number];

const HEIGHT = 100;
/** How far, in hundredths of the height, a point may sit off the line and still be dropped. */
const TOLERANCE = 0.35;
const STEPS_PER_CURVE = 5;
const SMALLEST_RING = 4;

function curvePoint([start, first, second, end]: readonly Point[], along: number): Point {
  const back = 1 - along;
  const at = (axis: 0 | 1) =>
    back ** 3 * start![axis] +
    3 * back ** 2 * along * first![axis] +
    3 * back * along ** 2 * second![axis] +
    along ** 3 * end![axis];
  return [at(0), at(1)];
}

/** The numbers after a command, as points. */
function pointsIn(numbers: string): Point[] {
  const values = (numbers.match(/-?\d*\.?\d+(?:e-?\d+)?/gi) ?? []).map(Number);
  return Array.from({ length: values.length / 2 }, (_item, index) => [values[index * 2]!, values[index * 2 + 1]!]);
}

/** The points a curve command passes through, from where the pen is. */
function curvePoints(here: Point, points: readonly Point[]): Point[] {
  return points.flatMap((end, index) => {
    if (index % 3 !== 2) return [];
    const start = index < 3 ? here : points[index - 3]!;
    const curve = [start, points[index - 2]!, points[index - 1]!, end];
    return Array.from({ length: STEPS_PER_CURVE }, (_item, step) => curvePoint(curve, (step + 1) / STEPS_PER_CURVE));
  });
}

/** A command's points in the drawing's own coordinates; relative curves count from each curve's start. */
function absolutePoints(here: Point, command: string, numbers: string): Point[] {
  const points = pointsIn(numbers);
  if (command === command.toUpperCase()) return points;
  const pointsPerStep = command === 'c' ? 3 : 1;
  const placed: Point[] = [];
  points.forEach(([across, down], index) => {
    const from = placed[index - (index % pointsPerStep) - 1] ?? here;
    placed.push([from[0] + across, from[1] + down]);
  });
  return placed;
}

/** Every closed ring of a path that uses only the commands a tracer writes: M, L, C and Z. */
function ringsOf(path: string): Point[][] {
  const rings: Point[][] = [];
  let here: Point = [0, 0];
  for (const [, command, numbers] of path.matchAll(/([a-z])([^a-z]*)/gi) as Iterable<[string, string, string]>) {
    const kind = command.toUpperCase();
    if (!'MLCZ'.includes(kind)) throw new Error(`An outline uses ${command}, which isn't handled`);
    const points = absolutePoints(here, command, numbers);
    if (kind === 'M') rings.push([]);
    rings.at(-1)!.push(...(kind === 'C' ? curvePoints(here, points) : points));
    here = kind === 'Z' ? rings.at(-1)![0]! : points.at(-1)!;
  }
  return rings;
}

function distanceToLine([across, down]: Point, [fromX, fromY]: Point, [toX, toY]: Point): number {
  const length = Math.hypot(toX - fromX, toY - fromY);
  if (length === 0) return Math.hypot(across - fromX, down - fromY);
  return Math.abs((toX - fromX) * (fromY - down) - (fromX - across) * (toY - fromY)) / length;
}

/** Douglas and Peucker's way of thinning a line. */
function thin(points: Point[]): Point[] {
  if (points.length < 3) return points;
  const [first, last] = [points[0]!, points.at(-1)!];
  const distances = points.map((point) => distanceToLine(point, first, last));
  const furthest = distances.indexOf(Math.max(...distances));
  if (distances[furthest]! < TOLERANCE) return [first, last];
  return [...thin(points.slice(0, furthest + 1)).slice(0, -1), ...thin(points.slice(furthest))];
}

/** Whether the drawing is flipped upside down, as tracers leave it. */
const isFlipped = (svg: string) => /scale\([^)]*,\s*-/.test(svg);

/** The least and most of some numbers. */
const rangeOf = (values: readonly number[]): [least: number, most: number] => [
  Math.min(...values),
  Math.max(...values),
];

/** One path of the whole drawing, 100 tall, with how wide that makes it. */
export function outlineOf(svg: string): { path: string; width: number } {
  const flip = isFlipped(svg) ? -1 : 1;
  const rings = [...svg.matchAll(/<path[^>]*?\sd="([^"]+)"/g)]
    .flatMap(([, path]) => ringsOf(path!))
    .map((ring) => ring.map(([across, down]): Point => [across, down * flip]));
  const [left, right] = rangeOf(rings.flat().map(([across]) => across));
  const [top, bottom] = rangeOf(rings.flat().map(([, down]) => down));
  const scale = HEIGHT / (bottom - top);
  const written = rings
    .map((ring) => thin(ring.map(([across, down]): Point => [(across - left) * scale, (down - top) * scale])))
    .filter((ring) => ring.length >= SMALLEST_RING)
    .map((ring) => `M${ring.map((point) => point.map((part) => part.toFixed(1)).join(',')).join(' ')}Z`);
  return { path: written.join(''), width: Math.round((right - left) * scale) };
}
