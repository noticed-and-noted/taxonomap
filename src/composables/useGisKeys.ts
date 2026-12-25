/** GIS mode's keys: V selects, A, R and C draw, M measures, T opens the table, Escape stops and Enter finishes. */
import { onScopeDispose } from 'vue';
import type { DrawTool } from '~/lib/areas/draft';
import { $draft, cancelDraft, finishDraft, startDraft, stopReshaping, undo } from '~/stores/drawn';
import { $isTableOpen } from '~/stores/gis';

const TOOL_KEYS: Readonly<Record<string, DrawTool>> = { a: 'polygon', r: 'rectangle', c: 'circle', m: 'line' };
/** What takes typing or a press of its own. */
const TYPING = 'input, textarea, select, [contenteditable], dialog';

function putDown() {
  cancelDraft();
  stopReshaping();
}

const ACTIONS: Readonly<Record<string, () => void>> = {
  v: putDown,
  escape: putDown,
  t: () => $isTableOpen.set(!$isTableOpen.get()),
};

/** Acts on a key pressed anywhere on the page but in a field. */
function onKey(event: KeyboardEvent) {
  const target = event.target as Element;
  if (event.defaultPrevented || event.altKey || target.closest(TYPING)) return;
  const key = event.key.toLowerCase();
  if (event.metaKey || event.ctrlKey) {
    if (key !== 'z' || event.shiftKey) return;
    event.preventDefault();
    undo();
    return;
  }
  const tool = TOOL_KEYS[key];
  if (tool) startDraft(tool);
  // On the map Enter drops a place, and on a button it presses it.
  else if (key === 'enter' && target === document.body && $draft.get()) finishDraft();
  else ACTIONS[key]?.();
}

/** Listens for the keys until the mode is left. */
export function useGisKeys(): void {
  document.addEventListener('keydown', onKey);
  onScopeDispose(() => document.removeEventListener('keydown', onKey));
}
