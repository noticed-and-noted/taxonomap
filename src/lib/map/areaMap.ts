/**
 * Areas on the map: what is drawn of them, and what a click, a key or the pointer does to them. A click adds a place to
 * the area being drawn, or selects the area under it; clicking the first or last corner again finishes a polygon (so a
 * double click does too).
 */
import type { Map as MlMap } from 'maplibre-gl';
import { draftShape, withPlace, type Draft } from '~/lib/areas/draft';
import { contains, cornersOf, measureShape, ringOf, type MapArea } from '~/lib/areas/model';
import type { LngLat } from '~/lib/gbif/params';
import {
  $areas,
  $draft,
  $selectedAreaIndex,
  addDraftPlace,
  cancelDraft,
  finishDraft,
  selectArea,
  undoDraft,
} from '~/stores/areas';
import { pointOf } from './screen';
import type { AreaPart } from './style';

/** How near a corner, in px, a click must be to finish on it: room for a fingertip. */
const FINISH_DISTANCE_PX = 14;

/** A point on the map's canvas, in CSS pixels. */
interface ScreenPoint {
  x: number;
  y: number;
}

/** A feature of the `areas` source. */
function feature(part: AreaPart, geometry: GeoJSON.Geometry, properties: object = {}): GeoJSON.Feature {
  return { type: 'Feature', properties: { part, ...properties }, geometry };
}

/** The area being drawn: its line on to the pointer, or its outline once it has one, and the corners so far. */
function draftFeatures(draft: Draft, pointer: LngLat | null): GeoJSON.Feature[] {
  const ahead = pointer ? withPlace(draft, pointer) : draft;
  const shape = draftShape(ahead);
  const line = shape ? ringOf(shape) : ahead.places.map((place) => [...place]);
  const corners = draft.places.map((place) => feature('corner', { type: 'Point', coordinates: [...place] }));
  // A line needs two ends.
  if (line.length < 2) return corners;
  return [feature('draft', { type: 'LineString', coordinates: line }), ...corners];
}

/** The areas, and the one being drawn, as the `areas` source's data. */
export function areasGeoJson(
  areas: readonly MapArea[],
  selectedIndex: number,
  draft: Draft | null,
  pointer: LngLat | null,
): GeoJSON.FeatureCollection {
  const drawn = areas.map(({ name, shape }, index) =>
    feature('area', { type: 'Polygon', coordinates: [ringOf(shape)] }, { name, isSelected: index === selectedIndex }),
  );
  return { type: 'FeatureCollection', features: [...drawn, ...(draft ? draftFeatures(draft, pointer) : [])] };
}

/** The area at a place, the smallest where they overlap; -1 for none. */
export function areaAt(areas: readonly MapArea[], place: LngLat): number {
  const [smallest] = areas
    .map((area, index) => ({ index, shape: area.shape }))
    .filter(({ shape }) => contains(cornersOf(shape), place))
    .sort((left, right) => measureShape(left.shape).km2 - measureShape(right.shape).km2);
  return smallest?.index ?? -1;
}

/** Whether a click is on the first or last corner of a polygon that can be finished. */
function isOnEndCorner(map: MlMap, draft: Draft, point: ScreenPoint): boolean {
  if (draft.tool !== 'polygon' || !draftShape(draft)) return false;
  return [draft.places[0]!, draft.places.at(-1)!].some((place) => {
    const corner = pointOf(map, place);
    return Math.hypot(corner.x - point.x, corner.y - point.y) <= FINISH_DISTANCE_PX;
  });
}

/** A click with nothing being drawn picks the area under it; else it adds a corner, or finishes on an end one. */
function pick(map: MlMap, point: ScreenPoint, place: LngLat) {
  const draft = $draft.get();
  if (!draft) {
    const index = areaAt($areas.get(), place);
    if (index >= 0) selectArea(index);
  } else if (isOnEndCorner(map, draft, point)) finishDraft();
  else addDraftPlace(place);
}

/** Backspace takes a corner back and Escape stops drawing; returns whether the key was used. */
function pressKey(key: string): boolean {
  if (!$draft.get() || (key !== 'Backspace' && key !== 'Escape')) return false;
  if (key === 'Backspace') undoDraft();
  else cancelDraft();
  return true;
}

/** The drawing's hold on the map, for the map island to pass its events to. */
export interface AreaDrawing {
  /** What to draw now, for a style that has just loaded. */
  data: () => GeoJSON.FeatureCollection;
  /** A click, or Enter at the crosshair. */
  pick: (point: ScreenPoint, place: LngLat) => void;
  /** The pointer moved; returns whether an area is being drawn, when the map shows no cell tips. */
  move: (place: LngLat) => boolean;
  /** Backspace takes a corner back and Escape stops drawing; returns whether the key was used. */
  key: (key: string) => boolean;
  destroy: () => void;
}

/**
 * Draws the areas and keeps them in step with the stores.
 * @param show Puts data in the `areas` source.
 * @param onDrawing Hears drawing start and stop.
 */
export function createAreaDrawing(
  map: MlMap,
  show: (data: GeoJSON.FeatureCollection) => void,
  onDrawing: (isDrawing: boolean) => void,
): AreaDrawing {
  let pointer: LngLat | null = null;
  const data = () => areasGeoJson($areas.get(), $selectedAreaIndex.get(), $draft.get(), pointer);
  const redraw = () => show(data());

  /** Starting: a double click must finish the area rather than zoom, and the keyboard draws from the map itself. */
  function onDraft(draft: Draft | null, before: Draft | null | undefined) {
    if (Boolean(draft) !== Boolean(before)) {
      pointer = null;
      if (draft) map.doubleClickZoom.disable();
      else map.doubleClickZoom.enable();
      if (draft) map.getCanvas().focus({ preventScroll: true });
      onDrawing(Boolean(draft));
    }
    redraw();
  }

  const stops = [$areas.listen(redraw), $selectedAreaIndex.listen(redraw), $draft.listen(onDraft)];

  return {
    data,
    pick: (point, place) => pick(map, point, place),
    move(place) {
      if (!$draft.get()) return false;
      pointer = place;
      redraw();
      return true;
    },
    key: pressKey,
    destroy: () => stops.forEach((stop) => stop()),
  };
}
