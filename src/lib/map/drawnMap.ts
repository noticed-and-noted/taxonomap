/**
 * GIS mode's areas and lines on the map: what is drawn of them, and what a click, a key or a drag does to them. A click
 * adds a place to the shape being drawn, or selects the area or line whose edge it is on; clicking an end corner again
 * finishes a shape (so a double click does too). While one is being reshaped, dragging inside it moves it.
 */
import type { Map as MlMap, MapMouseEvent, MapTouchEvent } from 'maplibre-gl';
import { draftShape, isOpenEnded, withPlace, type Draft } from '~/lib/areas/draft';
import { contains, cornersOf, ringOf, type DrawnShape, type MapItem } from '~/lib/areas/model';
import { movedBy } from '~/lib/areas/reshape';
import type { LngLat } from '~/lib/gbif/params';
import {
  $draft,
  $draggedShape,
  $drawn,
  $isReshaping,
  $selectedIndex,
  $selectedItem,
  $shownItems,
  addDraftPlace,
  cancelDraft,
  dropDraggedShape,
  finishDraft,
  selectItem,
  stopReshaping,
  undo,
} from '~/stores/drawn';
import { pointOf } from './screen';
import type { DrawnPart } from './style';

/** How near a corner, in px, a click must be to finish on it: room for a fingertip. */
const FINISH_DISTANCE_PX = 14;
/** How near an edge, in px, a click must be to select what it belongs to. */
const EDGE_DISTANCE_PX = 8;

/** A point on the map's canvas, in CSS pixels. */
interface ScreenPoint {
  x: number;
  y: number;
}

/** A feature of the `drawn` source. */
function feature(part: DrawnPart, geometry: GeoJSON.Geometry, isSelected = false): GeoJSON.Feature {
  return { type: 'Feature', properties: { part, isSelected }, geometry };
}

/** The edge of a shape as a path, an area's back to where it starts. */
function edgeOf(shape: DrawnShape): [number, number][] {
  return shape.kind === 'line' ? shape.corners.map(([lng, lat]) => [lng, lat]) : ringOf(shape);
}

/** What is being drawn, on to the pointer: its edge, and its inside once it has one. */
function draftFeatures(draft: Draft, pointer: LngLat | null): GeoJSON.Feature[] {
  const ahead = pointer ? withPlace(draft, pointer) : draft;
  const shape = draftShape(ahead);
  const edge = shape ? edgeOf(shape) : ahead.places.map(([lng, lat]): [number, number] => [lng, lat]);
  // A line needs two ends.
  if (edge.length < 2) return [];
  const line = feature('draft', { type: 'LineString', coordinates: edge });
  if (!shape || shape.kind === 'line') return [line];
  return [feature('inside', { type: 'Polygon', coordinates: [edge] }), line];
}

/** The areas and lines, and the one being drawn, as the `drawn` source's data. */
export function drawnGeoJson(
  items: readonly MapItem[],
  selectedIndex: number | null,
  draft: Draft | null,
  pointer: LngLat | null,
): GeoJSON.FeatureCollection {
  const edges = items.map(({ shape }, index) =>
    feature('edge', { type: 'LineString', coordinates: edgeOf(shape) }, index === selectedIndex),
  );
  return { type: 'FeatureCollection', features: [...edges, ...(draft ? draftFeatures(draft, pointer) : [])] };
}

/** How far a point is from a side, in px. */
function distanceToSide(point: ScreenPoint, start: ScreenPoint, end: ScreenPoint): number {
  const [across, down] = [end.x - start.x, end.y - start.y];
  const lengthSquared = across ** 2 + down ** 2;
  const along = lengthSquared ? ((point.x - start.x) * across + (point.y - start.y) * down) / lengthSquared : 0;
  const share = Math.min(1, Math.max(0, along));
  return Math.hypot(start.x + across * share - point.x, start.y + down * share - point.y);
}

/** The area or line whose edge is at a point on the screen, the last drawn first; -1 for none. */
export function itemAt(map: Pick<MlMap, 'getCenter' | 'project'>, items: readonly MapItem[], point: ScreenPoint) {
  return items.findLastIndex(({ shape }) => {
    const path = edgeOf(shape).map((place) => pointOf(map, place));
    return path.some((end, index) => index && distanceToSide(point, path[index - 1]!, end) <= EDGE_DISTANCE_PX);
  });
}

/** Whether a click is on the first or last corner of a shape that can be finished; a line's first is not an end. */
function isOnEndCorner(map: MlMap, draft: Draft, point: ScreenPoint): boolean {
  if (!isOpenEnded(draft.tool) || !draftShape(draft)) return false;
  const last = draft.places.at(-1)!;
  return (draft.tool === 'line' ? [last] : [draft.places[0]!, last]).some((place) => {
    const corner = pointOf(map, place);
    return Math.hypot(corner.x - point.x, corner.y - point.y) <= FINISH_DISTANCE_PX;
  });
}

/** Uses a click if it is for what is drawn: adds a corner, finishes on an end one, or selects what its edge belongs to. */
function pick(map: MlMap, point: ScreenPoint, place: LngLat): boolean {
  const draft = $draft.get();
  if (draft) {
    if (isOnEndCorner(map, draft, point)) finishDraft();
    else addDraftPlace(place);
    return true;
  }
  const index = itemAt(map, $drawn.get(), point);
  if (index >= 0 && index !== $selectedIndex.get()) selectItem(index);
  return index >= 0 || $isReshaping.get();
}

/** What a key does while a shape is drawn or reshaped; returns whether it was used. */
function pressKey(key: string): boolean {
  if ($draft.get()) {
    const actions: Record<string, () => void> = { Backspace: undo, Escape: cancelDraft };
    actions[key]?.();
    return key in actions;
  }
  if (!$isReshaping.get() || key !== 'Escape') return false;
  stopReshaping();
  return true;
}

/** Moves the shape being reshaped with a drag that starts inside it, and returns how to stop. */
function moveByDragging(map: MlMap): () => void {
  let drag: { shape: DrawnShape; from: LngLat } | null = null;

  function start(event: MapMouseEvent | MapTouchEvent) {
    const shape = $isReshaping.get() ? $selectedItem.get()?.shape : undefined;
    const from: LngLat = [event.lngLat.lng, event.lngLat.lat];
    if (!shape || !contains(cornersOf(shape), from)) return;
    // The map would pan with it.
    event.preventDefault();
    drag = { shape, from };
  }

  function move({ lngLat }: MapMouseEvent | MapTouchEvent) {
    if (drag) $draggedShape.set(movedBy(drag.shape, drag.from, [lngLat.lng, lngLat.lat]));
  }

  function end() {
    if (drag) dropDraggedShape();
    drag = null;
  }

  const listeners = {
    mousedown: start,
    touchstart: start,
    mousemove: move,
    touchmove: move,
    mouseup: end,
    touchend: end,
  };
  const events = Object.entries(listeners) as [keyof typeof listeners, typeof start][];
  events.forEach(([event, listener]) => map.on(event, listener));
  return () => events.forEach(([event, listener]) => map.off(event, listener));
}

/** The drawing's hold on the map, for the map island to pass its events to. */
export interface DrawnItems {
  /** What to draw now, for a style that has just loaded. */
  data: () => GeoJSON.FeatureCollection;
  /** A click, or Enter at the crosshair; returns whether it was for what is drawn. */
  pick: (point: ScreenPoint, place: LngLat) => boolean;
  /** The pointer moved; returns whether something is being drawn, when the map shows no hexagon under it. */
  move: (place: LngLat) => boolean;
  /** A key pressed on the map; returns whether it was used. */
  key: (key: string) => boolean;
  destroy: () => void;
}

/**
 * Draws the areas and lines and keeps them in step with the stores.
 * @param show Puts data in the `drawn` source.
 * @param onDrawing Hears drawing start and stop.
 */
export function createDrawnItems(
  map: MlMap,
  show: (data: GeoJSON.FeatureCollection) => void,
  onDrawing: (isDrawing: boolean) => void,
): DrawnItems {
  let pointer: LngLat | null = null;
  const data = () => drawnGeoJson($shownItems.get(), $selectedIndex.get(), $draft.get(), pointer);
  const redraw = () => show(data());

  /** Starting: a double click must finish the shape rather than zoom, and the keyboard draws from the map itself. */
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

  const stops = [
    $shownItems.listen(redraw),
    $selectedIndex.listen(redraw),
    $draft.listen(onDraft),
    moveByDragging(map),
  ];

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
