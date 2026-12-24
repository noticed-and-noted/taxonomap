/**
 * The areas Areas mode analyses: shapes drawn on the map, imported or taken from the view, how big they are and the
 * outline GBIF is asked about.
 */
import { polygonToWkt, round, type LngLat } from '~/lib/gbif/params';
import { ringAreaKm2 } from '~/lib/map/ringArea';

/** A polygon by its corners (open: the first is not repeated), or a circle by its centre and radius. */
export type AreaShape =
  { kind: 'polygon'; corners: readonly LngLat[] } | { kind: 'circle'; centre: LngLat; radiusKm: number };

export interface MapArea {
  name: string;
  shape: AreaShape;
}

/** The most areas at once: each costs GBIF requests, and more columns than this can't be compared side by side. */
export const MAX_AREAS = 5;

/** The most corners an area keeps, so its outline fits in the page's address and in GBIF's. */
export const MAX_CORNERS = 60;

/** The longest name kept: it is part of the page's address. */
export const MAX_NAME_LENGTH = 40;

/** Decimal places kept for a corner: about 10 m, as GBIF is asked. */
export const CORNER_DECIMALS = 4;

/** Decimal places kept for a radius in km: 10 m. */
export const RADIUS_DECIMALS = 2;

const MIN_CORNERS = 3;
const MIN_RADIUS_KM = 0.05;
const MAX_RADIUS_KM = 1000;
/** GBIF reads an outline wider than half the globe as the other half. */
const MAX_WIDTH_DEGREES = 179;
/** Closer to a pole than this, an outline can't be drawn on a longitude and latitude grid. */
const MAX_LATITUDE = 88;
const CIRCLE_SIDES = 36;
const EARTH_RADIUS_KM = 6371.0088;
const HALF_TURN = 180;
const FULL_TURN = 360;

const toRadians = (degrees: number) => (degrees * Math.PI) / HALF_TURN;
const toDegrees = (radians: number) => (radians * HALF_TURN) / Math.PI;

/** The distance between two places on the globe, in km (the haversine formula). */
export function distanceKm(from: LngLat, to: LngLat): number {
  const [fromLat, toLat] = [toRadians(from[1]), toRadians(to[1])];
  const halfLat = Math.sin((toLat - fromLat) / 2);
  const halfLng = Math.sin(toRadians(to[0] - from[0]) / 2);
  const chord = halfLat ** 2 + Math.cos(fromLat) * Math.cos(toLat) * halfLng ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(chord)));
}

/** A longitude moved by whole turns to the copy nearest another, so an outline over the 180° line stays in one piece. */
export function nearestTurn(lng: number, toLng: number): number {
  return lng + Math.round((toLng - lng) / FULL_TURN) * FULL_TURN;
}

/** The corners of a circle on the globe, anticlockwise from the east. */
function circleCorners(centre: LngLat, radiusKm: number): LngLat[] {
  const angle = radiusKm / EARTH_RADIUS_KM;
  const lat = toRadians(centre[1]);
  return Array.from({ length: CIRCLE_SIDES }, (_unused, index): LngLat => {
    const bearing = Math.PI / 2 - (index / CIRCLE_SIDES) * 2 * Math.PI;
    const sinLat = Math.sin(lat) * Math.cos(angle) + Math.cos(lat) * Math.sin(angle) * Math.cos(bearing);
    const eastward = Math.sin(bearing) * Math.sin(angle) * Math.cos(lat);
    const lngOffset = Math.atan2(eastward, Math.cos(angle) - Math.sin(lat) * sinLat);
    return [centre[0] + toDegrees(lngOffset), toDegrees(Math.asin(sinLat))];
  });
}

/** A shape's corners, a circle's worked out from its centre and radius. */
export function cornersOf(shape: AreaShape): readonly LngLat[] {
  return shape.kind === 'polygon' ? shape.corners : circleCorners(shape.centre, shape.radiusKm);
}

/** A shape's outline as a closed ring, as GeoJSON draws it. */
export function ringOf(shape: AreaShape): [number, number][] {
  const corners = cornersOf(shape).map(([lng, lat]): [number, number] => [lng, lat]);
  return [...corners, corners[0]!];
}

/** A shape's outline as GBIF takes it. */
export function areaWkt(shape: AreaShape): string {
  return polygonToWkt(cornersOf(shape), CORNER_DECIMALS);
}

/** How big a shape is: the ground it covers and the length of its edge. */
export interface AreaSize {
  km2: number;
  perimeterKm: number;
}

/** Measures a shape on the globe. */
export function measureShape(shape: AreaShape): AreaSize {
  const ring = ringOf(shape);
  return { km2: ringAreaKm2(ring), perimeterKm: pathLengthKm(ring) };
}

/** The length of a line through some places, in km. */
export function pathLengthKm(path: readonly LngLat[]): number {
  return path.slice(1).reduce((total, place, index) => total + distanceKm(path[index]!, place), 0);
}

/** Why a shape can't be analysed, in words for the viewer. */
export type ShapeProblem = 'too-few-corners' | 'crosses-itself' | 'too-wide' | 'too-small' | 'near-pole' | 'too-large';

export const PROBLEM_TEXT: Readonly<Record<ShapeProblem, string>> = {
  'too-few-corners': 'An area needs at least three corners.',
  'crosses-itself': 'The outline crosses itself. Undo the last corner and go round the edge in order.',
  'too-wide': 'That is too wide to analyse. Keep it under half the globe across.',
  'too-small': 'That is too small to analyse. Zoom in and draw it larger.',
  'near-pole': 'Areas this close to a pole can’t be analysed.',
  'too-large': `That is too large. A circle can be up to ${MAX_RADIUS_KM.toLocaleString('en')} km in radius.`,
};

/** What stops a shape being analysed, or null when nothing does. */
export function shapeProblem(shape: AreaShape): ShapeProblem | null {
  if (shape.kind === 'circle' && shape.radiusKm > MAX_RADIUS_KM) return 'too-large';
  if (shape.kind === 'circle' && shape.radiusKm < MIN_RADIUS_KM) return 'too-small';
  if (shape.kind === 'circle' && reachesPole(shape.centre, shape.radiusKm)) return 'near-pole';
  const corners = cornersOf(shape);
  if (corners.length < MIN_CORNERS) return 'too-few-corners';
  const lngs = corners.map(([lng]) => lng);
  if (Math.max(...lngs) - Math.min(...lngs) > MAX_WIDTH_DEGREES) return 'too-wide';
  if (corners.some(([, lat]) => Math.abs(lat) > MAX_LATITUDE)) return 'near-pole';
  if (crossesItself(corners)) return 'crosses-itself';
  return ringAreaKm2(corners) < Math.PI * MIN_RADIUS_KM ** 2 ? 'too-small' : null;
}

/** Whether a circle comes closer to a pole than an outline can be drawn. */
function reachesPole(centre: LngLat, radiusKm: number): boolean {
  return Math.abs(centre[1]) + toDegrees(radiusKm / EARTH_RADIUS_KM) > MAX_LATITUDE;
}

/** Which side of the line from one place to another a third lies on: positive for the left. */
function sideOf(from: LngLat, to: LngLat, place: LngLat): number {
  return Math.sign((to[0] - from[0]) * (place[1] - from[1]) - (to[1] - from[1]) * (place[0] - from[0]));
}

type Edge = readonly [LngLat, LngLat];

/** Whether two edges properly cross; ones that only touch at an end don't. */
function edgesCross([startA, endA]: Edge, [startB, endB]: Edge): boolean {
  const isSplitByA = sideOf(startA, endA, startB) * sideOf(startA, endA, endB) < 0;
  return isSplitByA && sideOf(startB, endB, startA) * sideOf(startB, endB, endA) < 0;
}

/** Whether any two edges of an outline cross. */
export function crossesItself(corners: readonly LngLat[]): boolean {
  const edges = corners.map((corner, index): Edge => [corner, corners[(index + 1) % corners.length]!]);
  return edges.some((edge, index) => edges.slice(index + 1).some((other) => edgesCross(edge, other)));
}

/** A shape rounded as the page's address keeps it, with corners that round to the same place dropped. */
export function tidyShape(shape: AreaShape): AreaShape {
  const tidyPlace = ([lng, lat]: LngLat): LngLat => [round(lng, CORNER_DECIMALS), round(lat, CORNER_DECIMALS)];
  if (shape.kind === 'circle') {
    return { kind: 'circle', centre: tidyPlace(shape.centre), radiusKm: round(shape.radiusKm, RADIUS_DECIMALS) };
  }
  const corners = shape.corners.map(tidyPlace);
  return {
    kind: 'polygon',
    corners: corners.filter((corner, index) => {
      const after = corners[(index + 1) % corners.length]!;
      return corner[0] !== after[0] || corner[1] !== after[1];
    }),
  };
}

const FIRST_LETTER_CODE = 65;
const LETTERS = Array.from({ length: 26 }, (_unused, index) => String.fromCharCode(FIRST_LETTER_CODE + index));

/** The next free default name: "Area A", "Area B" and so on. */
export function nextAreaName(areas: readonly MapArea[]): string {
  const taken = new Set(areas.map((area) => area.name));
  // There are more letters than areas, so one is always free.
  return LETTERS.map((letter) => `Area ${letter}`).find((name) => !taken.has(name))!;
}

/** Whether a place is inside an outline (the even-odd rule), whichever turn of the globe its longitude is on. */
export function contains(corners: readonly LngLat[], [lng, lat]: LngLat): boolean {
  const nearLng = nearestTurn(lng, corners[0]![0]);
  return corners.reduce((isInside, [endLng, endLat], index) => {
    const [startLng, startLat] = corners[(index + corners.length - 1) % corners.length]!;
    if (startLat > lat === endLat > lat) return isInside;
    const crossingLng = startLng + ((lat - startLat) / (endLat - startLat)) * (endLng - startLng);
    return nearLng < crossingLng ? !isInside : isInside;
  }, false);
}
