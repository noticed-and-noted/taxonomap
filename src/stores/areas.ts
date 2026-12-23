/**
 * Areas mode's state: the areas (in the address, so a view can be shared and Back undoes a change), which one the
 * panel is on, and the one being drawn.
 */
import { atom, computed } from 'nanostores';
import { decodeAreas, encodeAreas, tidyName } from '~/lib/areas/codec';
import { draftShape, isComplete, withoutLast, withPlace, type Draft, type DrawTool } from '~/lib/areas/draft';
import {
  MAX_AREAS,
  nextAreaName,
  shapeProblem,
  tidyShape,
  type AreaShape,
  type MapArea,
  type ShapeProblem,
} from '~/lib/areas/model';
import type { LngLat } from '~/lib/gbif/params';
import { codecs, urlAtom } from './url-sync';

/** Areas mode on the map page (`?areas=1`). */
export const $areasMode = urlAtom(codecs.bool('areas', { scope: 'map' }));

/** The areas, in the order they were added. */
export const $areas = urlAtom<MapArea[]>({
  key: 'ag',
  default: [],
  scope: 'map',
  parse: decodeAreas,
  serialize: encodeAreas,
});

/** Which area was picked; read it through `$selectedAreaIndex`, as Back may have taken that area away. */
const $pickedIndex = atom(0);

/** The area the panel is on; -1 with no areas. */
export const $selectedAreaIndex = computed([$areas, $pickedIndex], (areas, index) => Math.min(index, areas.length - 1));

/** The area being drawn; null when none is. */
export const $draft = atom<Draft | null>(null);

/** Why the area being drawn can't be finished as it is; null when nothing has gone wrong. */
export const $draftProblem = atom<ShapeProblem | null>(null);

export const AREA_TABS = ['overview', 'species', 'compare'] as const;
export type AreaTab = (typeof AREA_TABS)[number];

/** The panel's open tab. */
export const $areasTab = atom<AreaTab>('overview');

/** Whether the panel is showing; the phone's bottom button opens it again once it's slid away. */
export const $areasPanelOpen = atom(true);

/** The selected area's records, for the header's summary; null until they are counted. */
export const $areaTotal = atom<number | null>(null);

/** Whether the selected area's records could not be counted, so nothing waits on `$areaTotal`. */
export const $areaCountFailed = atom(false);

/** Puts the panel on an area. */
export function selectArea(index: number): void {
  $pickedIndex.set(index);
}

/** Adds areas after the others, as many as fit, and selects the first of them. */
export function addAreas(added: readonly MapArea[]): void {
  const areas = $areas.get();
  const next = [...areas, ...added].slice(0, MAX_AREAS);
  if (next.length === areas.length) return;
  $areas.set(next);
  selectArea(areas.length);
}

/**
 * Adds a shape as a new area with the next free name, unless something is wrong with it.
 * @returns What is wrong, or null once it is added.
 */
export function addShape(shape: AreaShape): ShapeProblem | null {
  const tidy = tidyShape(shape);
  const problem = shapeProblem(tidy);
  if (!problem) addAreas([{ name: nextAreaName($areas.get()), shape: tidy }]);
  return problem;
}

/** Takes an area away; the one after it is then selected. */
export function removeArea(index: number): void {
  $areas.set($areas.get().filter((_area, position) => position !== index));
  selectArea(index);
}

/** Renames an area; a name with nothing in it is ignored. */
export function renameArea(index: number, name: string): void {
  const tidy = tidyName(name);
  const areas = $areas.get();
  if (!tidy || areas[index]!.name === tidy) return;
  $areas.set(areas.map((area, position) => (position === index ? { ...area, name: tidy } : area)));
}

/** Starts drawing with a tool, if there is room for another area. */
export function startDraft(tool: DrawTool): void {
  if ($areas.get().length >= MAX_AREAS) return;
  $draftProblem.set(null);
  $draft.set({ tool, places: [] });
}

/** Stops drawing, keeping nothing. */
export function cancelDraft(): void {
  $draftProblem.set(null);
  $draft.set(null);
}

/** Takes back the last place clicked. */
export function undoDraft(): void {
  const draft = $draft.get();
  if (!draft) return;
  $draftProblem.set(null);
  $draft.set(withoutLast(draft));
}

/** Makes the drawn shape an area. One that can't be analysed stays in hand, with what is wrong in `$draftProblem`. */
export function finishDraft(): void {
  const draft = $draft.get();
  const shape = draft && draftShape(draft);
  if (!shape) return;
  const problem = addShape(shape);
  if (!problem) return cancelDraft();
  // A rectangle or circle has all its places, so the last is taken back for another try.
  if (draft.tool !== 'polygon') $draft.set(withoutLast(draft));
  $draftProblem.set(problem);
}

/** Adds a clicked place to the area being drawn, finishing it when that is its last. */
export function addDraftPlace(place: LngLat): void {
  const draft = $draft.get();
  if (!draft) return;
  const next = withPlace(draft, place);
  $draftProblem.set(null);
  $draft.set(next);
  if (isComplete(next)) finishDraft();
}

/** The areas as they were when the mode was last left this visit, put back on coming back to it. */
let leftAreas: MapArea[] = [];

/** Leaves the mode, dropping its keys from the address and keeping the areas to come back to. */
export function exitAreas(): void {
  leftAreas = $areas.get();
  cancelDraft();
  $areasMode.set(false);
  $areas.set([]);
  $areasPanelOpen.set(true);
  $areaTotal.set(null);
  $areaCountFailed.set(false);
}

/** Enters the mode with the areas it was last left with. */
export function enterAreas(): void {
  $areasMode.set(true);
  $areas.set(leftAreas);
}
