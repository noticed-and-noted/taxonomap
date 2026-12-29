/** Reshaping what is drawn: the handles it is dragged by, and what dragging one, or the whole of it, makes. */
import type { LngLat } from '~/lib/gbif/params';
import { cornersOf, distanceKm, MAX_CORNERS, nearestTurn, type DrawnShape } from './model';

/** Something to drag: a corner (a circle's is on its edge), or the middle of a side, which becomes a corner. */
export interface ShapeHandle {
  kind: 'corner' | 'middle';
  /** The corner, or the one before the middle. */
  index: number;
  place: LngLat;
}

/** A shape with more corners than this has no handles between them: they would hide each other. */
const MOST_WITH_MIDDLES = 24;

const middleOfSide = (start: LngLat, end: LngLat): LngLat => [(start[0] + end[0]) / 2, (start[1] + end[1]) / 2];

function middles(shape: Exclude<DrawnShape, { kind: 'circle' }>): ShapeHandle[] {
  const { corners } = shape;
  if (corners.length > MOST_WITH_MIDDLES) return [];
  const sides = shape.kind === 'line' ? corners.slice(0, -1) : corners;
  return sides.map((corner, index) => ({
    kind: 'middle',
    index,
    place: middleOfSide(corner, corners[(index + 1) % corners.length]!),
  }));
}

/** A shape's handles, its corners last so they are on top. */
export function handlesOf(shape: DrawnShape): ShapeHandle[] {
  if (shape.kind === 'circle') return [{ kind: 'corner', index: 0, place: cornersOf(shape)[0]! }];
  const corners = shape.corners.map((place, index): ShapeHandle => ({ kind: 'corner', index, place }));
  return [...middles(shape), ...corners];
}

/** The shape with one of its handles at another place. */
export function withHandleAt(shape: DrawnShape, handle: ShapeHandle, [lng, lat]: LngLat): DrawnShape {
  const place: LngLat = [nearestTurn(lng, handle.place[0]), lat];
  if (shape.kind === 'circle') return { ...shape, radiusKm: distanceKm(shape.centre, place) };
  const isNew = handle.kind === 'middle';
  if (isNew && shape.corners.length >= MAX_CORNERS) return shape;
  const [start, dropped] = isNew ? [handle.index + 1, 0] : [handle.index, 1];
  return { ...shape, corners: shape.corners.toSpliced(start, dropped, place) };
}

/** The shape moved as far as the pointer went. */
export function movedBy(shape: DrawnShape, from: LngLat, to: LngLat): DrawnShape {
  const [lngStep, latStep] = [nearestTurn(to[0], from[0]) - from[0], to[1] - from[1]];
  const move = ([lng, lat]: LngLat): LngLat => [lng + lngStep, lat + latStep];
  if (shape.kind === 'circle') return { ...shape, centre: move(shape.centre) };
  return { ...shape, corners: shape.corners.map(move) };
}
