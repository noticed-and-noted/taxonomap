/**
 * Drawing an area, one click at a time, so a mouse, a finger and the keyboard all work alike: a polygon by its corners,
 * a rectangle by two opposite corners, a circle by its centre and a place on its edge.
 */
import type { LngLat } from '~/lib/gbif/params';
import { distanceKm, MAX_CORNERS, nearestTurn, type AreaShape } from './model';

export const DRAW_TOOLS = ['polygon', 'rectangle', 'circle'] as const;
export type DrawTool = (typeof DRAW_TOOLS)[number];

/** An area being drawn: the tool, and the places clicked so far. */
export interface Draft {
  tool: DrawTool;
  places: readonly LngLat[];
}

/** The fewest corners that can be closed into an area. */
const MIN_CORNERS = 3;

/** A rectangle's corners from two opposite ones. */
export function rectangleCorners([startLng, startLat]: LngLat, [endLng, endLat]: LngLat): LngLat[] {
  return [
    [startLng, startLat],
    [endLng, startLat],
    [endLng, endLat],
    [startLng, endLat],
  ];
}

/** The draft with another place, on the same turn of the globe as the last one. */
export function withPlace(draft: Draft, [lng, lat]: LngLat): Draft {
  const last = draft.places.at(-1);
  const place: LngLat = [last ? nearestTurn(lng, last[0]) : lng, lat];
  return { ...draft, places: [...draft.places, place] };
}

/** The draft without its last place. */
export function withoutLast(draft: Draft): Draft {
  return { ...draft, places: draft.places.slice(0, -1) };
}

/** The shape a draft's places make, or null while it needs more. */
export function draftShape({ tool, places }: Draft): AreaShape | null {
  const [start, end] = places;
  if (tool === 'polygon') return places.length >= MIN_CORNERS ? { kind: 'polygon', corners: places } : null;
  if (!start || !end) return null;
  if (tool === 'rectangle') return { kind: 'polygon', corners: rectangleCorners(start, end) };
  return { kind: 'circle', centre: start, radiusKm: distanceKm(start, end) };
}

/** Whether the last click finished the shape: a rectangle or circle takes two places, a polygon all it can hold. */
export function isComplete({ tool, places }: Draft): boolean {
  return places.length === (tool === 'polygon' ? MAX_CORNERS : 2);
}

/** What to do next, for the draw bar; `press` is "Click" or "Tap". */
export function draftHint({ tool, places }: Draft, press: 'Click' | 'Tap'): string {
  if (tool === 'rectangle') return places.length ? `${press} the opposite corner` : `${press} one corner`;
  if (tool === 'circle') return places.length ? `${press} a place on the edge` : `${press} the centre`;
  if (places.length < MIN_CORNERS) return places.length ? `${press} the next corner` : `${press} the first corner`;
  return `${press} the first corner again to finish`;
}
