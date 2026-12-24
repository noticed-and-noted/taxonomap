/** The globe as seen from far away: which side faces the viewer, and where a point on it lands on the canvas. */
import { cross, dot, eastNorth, normalise, toVector, type Vector } from './vectors';

/** A globe on a canvas: what faces the viewer, how large it is and where its middle sits, in CSS pixels. */
export interface GlobeView {
  lng: number;
  lat: number;
  radius: number;
  middle: [number, number];
}

/** Where a point on the globe lands; `depth` is 1 facing the viewer, 0 on the rim and less behind it. */
export interface Spot {
  left: number;
  top: number;
  depth: number;
}

export type Projector = (point: Vector) => Spot;

/** North can tilt towards the viewer only this far, so dragging never turns the globe upside down. */
const STEEPEST_LAT = 85;

/** Works out a view's projection once, for the thousands of points in a frame. */
export function projector({ lng, lat, radius, middle }: GlobeView): Projector {
  const facing = toVector(lng, lat);
  const { east, north } = eastNorth(facing);
  return (point) => ({
    left: middle[0] + dot(point, east) * radius,
    top: middle[1] - dot(point, north) * radius,
    depth: dot(point, facing),
  });
}

/** The point on the globe under a place on the canvas, or null off its edge. */
export function pointUnder({ lng, lat, radius, middle }: GlobeView, left: number, top: number): Vector | null {
  const [across, up] = [(left - middle[0]) / radius, (middle[1] - top) / radius];
  const distance = Math.hypot(across, up);
  if (distance > 1) return null;
  const facing = toVector(lng, lat);
  const { east, north } = eastNorth(facing);
  const depth = Math.sqrt(1 - distance ** 2);
  return normalise(
    [0, 1, 2].map((axis) => facing[axis]! * depth + east[axis]! * across + north[axis]! * up) as unknown as Vector,
  );
}

/** The view after a drag, the ground following the pointer. */
export function dragged(view: GlobeView, across: number, down: number): GlobeView {
  const perPixel = 180 / Math.PI / view.radius;
  // Near the poles a pixel spans more longitude; capped so the globe doesn't spin.
  const widen = Math.max(0.35, Math.cos((view.lat * Math.PI) / 180));
  return {
    ...view,
    lng: wrapLng(view.lng - (across * perPixel) / widen),
    lat: Math.max(-STEEPEST_LAT, Math.min(STEEPEST_LAT, view.lat + down * perPixel)),
  };
}

const wrapLng = (lng: number) => ((((lng + 180) % 360) + 360) % 360) - 180;

/** The view part of the way (0 to 1) to facing another place, turning the short way round. */
export function turnedTowards(view: GlobeView, target: { lng: number; lat: number }, share: number): GlobeView {
  const turn = wrapLng(target.lng - view.lng);
  return { ...view, lng: wrapLng(view.lng + turn * share), lat: view.lat + (target.lat - view.lat) * share };
}

/** The angle on the canvas, clockwise from up, of the way from one point to another. */
export function headingOnCanvas(project: Projector, from: Vector, to: Vector): number {
  // Only the first stretch of the way, as seen from its start, says which way it sets off.
  const along = normalise(cross(cross(from, to), from));
  const ahead = normalise([0, 1, 2].map((axis) => from[axis]! + along[axis]! * 0.02) as unknown as Vector);
  const [start, end] = [project(from), project(ahead)];
  return Math.atan2(end.left - start.left, start.top - end.top);
}
