/**
 * What GIS mode has on the map: the areas and lines drawn (in the address, so a view can be shared and Back undoes a
 * change), the hexagons picked, which of them the panel is on, the shape being drawn and the one being reshaped.
 */
import { atom, computed } from 'nanostores';
import { decodeItems, encodeItems, tidyName, withinLimits } from '~/lib/areas/codec';
import {
  draftShape,
  isComplete,
  isOpenEnded,
  withoutLast,
  withPlace,
  type Draft,
  type DrawTool,
} from '~/lib/areas/draft';
import {
  isArea,
  MAX_AREAS,
  MAX_LINES,
  nextItemName,
  shapeProblem,
  tidyShape,
  type DrawnShape,
  type MapItem,
  type ShapeProblem,
} from '~/lib/areas/model';
import type { LngLat } from '~/lib/gbif/params';
import type { DotPoint } from '~/lib/map/dotSquare';
import type { GridHex } from '~/lib/richness/hexGrid';
import { urlAtom } from './url-sync';

/** The areas and lines, in the order they were added. */
export const $drawn = urlAtom<MapItem[]>({
  key: 'ag',
  default: [],
  scope: 'map',
  parse: decodeItems,
  serialize: encodeItems,
});

/** The areas alone. */
export const $areas = computed($drawn, (items) => items.filter(isArea));

/** Which one was picked; read it through `$selectedIndex`, as Back may have taken it away. A link opens on its first. */
const $pickedIndex = atom<number | null>(0);

/** The area or line the panel is on; null for none. */
export const $selectedIndex = computed([$drawn, $pickedIndex], (items, index) =>
  index !== null && index < items.length ? index : null,
);

export const $selectedItem = computed([$drawn, $selectedIndex], (items, index) =>
  index === null ? null : items[index]!,
);

/** The most hexagons picked at once: GBIF is asked about each one's outline. */
export const MAX_PICKED = 50;

/** The hexagons picked, which the panel is on before any area. */
export const $pickedHexes = atom<readonly GridHex[]>([]);

/** The one place picked, from the dots, which the panel is on before all else; null for none. */
export const $pickedPlace = atom<DotPoint | null>(null);

/** What is being drawn; null when nothing is. */
export const $draft = atom<Draft | null>(null);

/** Why the shape being drawn, or the one last let go of, won't do; null when nothing has gone wrong. */
export const $shapeProblem = atom<ShapeProblem | null>(null);

/** Whether the selected area or line shows handles to reshape it by. */
export const $isReshaping = atom(false);

/** The selected one's shape while it is dragged; null when none is. */
export const $draggedShape = atom<DrawnShape | null>(null);

/** What the map draws: the areas and lines, with the one being dragged as it is now. */
export const $shownItems = computed([$drawn, $selectedIndex, $draggedShape], (items, selected, dragged) =>
  dragged ? items.map((item, index) => (index === selected ? { ...item, shape: dragged } : item)) : items,
);

/** Steps back Undo keeps. */
const MOST_UNDONE = 30;

/** What was drawn before each change, the last one at the end. */
const $history = atom<readonly MapItem[][]>([]);

/** Whether Undo has anything to take back. */
export const $canUndo = computed([$history, $draft], (history, draft) =>
  Boolean(draft?.places.length || history.length),
);

/** Changes what is drawn, keeping it as it was for Undo. */
function change(next: MapItem[]) {
  $history.set([...$history.get(), $drawn.get()].slice(-MOST_UNDONE));
  $drawn.set(next);
}

/** Puts the panel on an area or line, or on none. */
export function selectItem(index: number | null): void {
  stopReshaping();
  $pickedPlace.set(null);
  $pickedHexes.set([]);
  $pickedIndex.set(index);
}

/** Drops whatever is selected, so the panel is on everything in view. */
export function clearSelection(): void {
  selectItem(null);
}

const isSameHex = (one: GridHex, other: GridHex) => one.place === other.place && one.level === other.level;

/**
 * Picks a hexagon, or lets go of one already picked.
 * @param isAdding Keeps the others picked too.
 */
export function pickHex(hex: GridHex, isAdding: boolean): void {
  const picked = $pickedHexes.get();
  const others = picked.filter((other) => !isSameHex(other, hex));
  const wasPicked = others.length < picked.length;
  $pickedPlace.set(null);
  $pickedIndex.set(null);
  stopReshaping();
  if (isAdding) $pickedHexes.set(wasPicked ? others : [...others, hex].slice(-MAX_PICKED));
  else $pickedHexes.set(wasPicked && picked.length === 1 ? [] : [hex]);
}

/** Picks a place, or lets go of the one already picked. */
export function pickPlace(point: DotPoint): void {
  const wasPicked = String($pickedPlace.get()) === String(point);
  selectItem(null);
  if (!wasPicked) $pickedPlace.set(point);
}

/** Whether another area, or another line, fits. */
export function hasRoomFor(kind: 'area' | 'line'): boolean {
  const areas = $areas.get().length;
  return kind === 'area' ? areas < MAX_AREAS : $drawn.get().length - areas < MAX_LINES;
}

/** Adds areas and lines after the others, as many as fit, and selects the first of them. */
export function addItems(added: readonly MapItem[]): void {
  const items = $drawn.get();
  const next = withinLimits([...items, ...added]);
  if (next.length === items.length) return;
  change(next);
  selectItem(items.length);
}

/**
 * Adds a shape with the next free name, unless something is wrong with it.
 * @returns What is wrong, or null once it is added.
 */
export function addShape(shape: DrawnShape): ShapeProblem | null {
  const tidy = tidyShape(shape);
  const problem = shapeProblem(tidy);
  if (!problem) addItems([{ name: nextItemName($drawn.get(), tidy.kind), shape: tidy }]);
  return problem;
}

/** Takes an area or line away. */
export function removeItem(index: number): void {
  const selected = $selectedIndex.get();
  change($drawn.get().filter((_item, position) => position !== index));
  if (selected === null) return;
  if (selected === index) selectItem(null);
  else if (selected > index) selectItem(selected - 1);
}

/** Renames an area or line; a name with nothing in it is ignored. */
export function renameItem(index: number, name: string): void {
  const tidy = tidyName(name);
  const items = $drawn.get();
  if (!tidy || items[index]!.name === tidy) return;
  $drawn.set(items.map((item, position) => (position === index ? { ...item, name: tidy } : item)));
}

/** Shows or hides the selected one's handles. */
export function toggleReshaping(): void {
  const isStarting = !$isReshaping.get();
  stopReshaping();
  $isReshaping.set(isStarting && $selectedIndex.get() !== null);
}

/** Puts the handles away. */
export function stopReshaping(): void {
  $draggedShape.set(null);
  $isReshaping.set(false);
  $shapeProblem.set(null);
}

/** Lets go of a dragged shape: it is kept, unless something is wrong with it, when it goes back as it was. */
export function dropDraggedShape(): void {
  const dragged = $draggedShape.get();
  const index = $selectedIndex.get();
  $draggedShape.set(null);
  if (!dragged || index === null) return;
  const shape = tidyShape(dragged);
  const problem = shapeProblem(shape);
  $shapeProblem.set(problem);
  if (!problem) change($drawn.get().map((item, position) => (position === index ? { ...item, shape } : item)));
}

/** Starts drawing with a tool, if there is room for what it draws. */
export function startDraft(tool: DrawTool): void {
  if (!hasRoomFor(tool === 'line' ? 'line' : 'area')) return;
  stopReshaping();
  $draft.set({ tool, places: [] });
}

/** Stops drawing, keeping nothing. */
export function cancelDraft(): void {
  $shapeProblem.set(null);
  $draft.set(null);
}

/** Takes back the last place clicked, or else the last change to what is drawn. */
export function undo(): void {
  $shapeProblem.set(null);
  const draft = $draft.get();
  if (draft?.places.length) {
    $draft.set(withoutLast(draft));
    return;
  }
  const history = $history.get();
  const before = history.at(-1);
  if (!before) return;
  $history.set(history.slice(0, -1));
  stopReshaping();
  $drawn.set(before);
}

/** Keeps the drawn shape. One that won't do stays in hand, with what is wrong in `$shapeProblem`. */
export function finishDraft(): void {
  const draft = $draft.get();
  const shape = draft && draftShape(draft);
  if (!shape) return;
  const problem = addShape(shape);
  if (!problem) return cancelDraft();
  // A rectangle or circle has all its places, so the last is taken back for another try.
  if (!isOpenEnded(draft.tool)) $draft.set(withoutLast(draft));
  $shapeProblem.set(problem);
}

/** Adds a clicked place to what is being drawn, finishing it when that is its last. */
export function addDraftPlace(place: LngLat): void {
  const draft = $draft.get();
  if (!draft) return;
  const next = withPlace(draft, place);
  $shapeProblem.set(null);
  $draft.set(next);
  if (isComplete(next)) finishDraft();
}

/** What was drawn when the mode was last left this visit, put back on coming back to it. */
let leftItems: MapItem[] = [];

/** Takes everything off the map, keeping what was drawn to come back to. */
export function putDrawingAway(): void {
  leftItems = $drawn.get();
  cancelDraft();
  clearSelection();
  $history.set([]);
  $drawn.set([]);
}

/** Puts back what was drawn when the mode was last left. */
export function bringDrawingBack(): void {
  $drawn.set(leftItems);
  $pickedIndex.set(0);
}
