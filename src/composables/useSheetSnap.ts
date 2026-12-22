import { ref, type Ref } from 'vue';

/** Below this share of the lowest snap's height, a drag lets go of the sheet (when it can close). */
const DISMISS_SHARE = 0.6;
/** Pointer travel, in px, that turns a press into a drag rather than a tap. */
const DRAG_THRESHOLD_PX = 4;

export interface SheetSnapOptions {
  /** How many snap points the sheet has, lowest first. */
  snapCount: number;
  /** The snap it starts at. */
  initial: number;
  /** A snap point's height in px right now, for finding the nearest one when a drag ends. */
  heightAt: (index: number) => number;
  /** Called when the sheet is dragged or stepped below its lowest snap; without it the sheet stays at the lowest. */
  onDismiss?: () => void;
}

/**
 * A bottom sheet's snap points: drag the element the events are bound to (pointer events, from anywhere on it,
 * buttons included) to the nearest one, tap the handle to step through them, or use the arrow keys. A drag that a
 * list inside can still scroll, or a sideways one, is left to the browser. The sheet sets its own height from `snap`
 * less `dragOffset`.
 * @returns The current snap, the live drag offset in px, whether a drag is under way, and the handlers to bind.
 */
export function useSheetSnap(options: SheetSnapOptions) {
  const snap = ref(options.initial);
  const dragOffset = ref(0);
  const isDragging = ref(false);
  let start = { clientX: 0, clientY: 0 }; // where the press went down
  let isPressed = false;
  let hasMoved = false;

  /** Starts tracking a press on the top bar; it only becomes a drag once the pointer travels, so taps still click. */
  function onPointerDown(event: PointerEvent) {
    // A photo opened from the sheet covers it, but its swipes still bubble up here.
    if ((event.target as Element | null)?.closest('dialog')) return;
    isPressed = true;
    hasMoved = false;
    start = { clientX: event.clientX, clientY: event.clientY };
  }

  /** Follows the pointer while pressed, taking hold of it (so a button under it gets no click) once it is a drag. */
  function onPointerMove(event: PointerEvent) {
    if (!isPressed) return;
    const travel = event.clientY - start.clientY;
    if (!isDragging.value) {
      const intent = pressIntent(event, event.clientX - start.clientX, travel);
      if (intent === 'release') isPressed = false;
      if (intent !== 'drag') return;
      isDragging.value = true;
      hasMoved = true;
      (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    }
    dragOffset.value = travel;
  }

  /** Lets go: snaps to the nearest point, or dismisses a sheet dragged well below its lowest. */
  function onPointerUp() {
    isPressed = false;
    if (!isDragging.value) return;
    isDragging.value = false;
    const sheetHeight = options.heightAt(snap.value) - dragOffset.value;
    dragOffset.value = 0;
    if (options.onDismiss && sheetHeight < options.heightAt(0) * DISMISS_SHARE) return options.onDismiss();
    snap.value = nearestSnap(options, sheetHeight);
  }

  /** A tap (not a drag) on the handle steps to the next snap, round to the lowest after the highest. */
  function onHandleClick(event: MouseEvent) {
    // A keyboard press (detail 0) has no pointer drag before it, so a drag's leftover flag must not swallow it.
    if (event.detail === 0 || !hasMoved) snap.value = (snap.value + 1) % options.snapCount;
    hasMoved = false;
  }

  const onKeydown = (event: KeyboardEvent) => stepWithArrowKeys(event, snap, options);

  const dragEvents = {
    pointerdown: onPointerDown,
    pointermove: onPointerMove,
    pointerup: onPointerUp,
    pointercancel: onPointerUp,
    touchmove: (event: TouchEvent) => isDragging.value && event.cancelable && event.preventDefault(), // no scroll while held
  };

  return { snap, dragOffset, isDragging, dragEvents, onHandleClick, onKeydown };
}

/**
 * What a press that has moved should become: still a tap (`wait`), a drag of the sheet, or the browser's to scroll
 * (`release`), as it went sideways or a list under it can still scroll that way.
 */
function pressIntent(event: PointerEvent, sideways: number, travel: number) {
  if (Math.max(Math.abs(sideways), Math.abs(travel)) <= DRAG_THRESHOLD_PX) return 'wait';
  if (Math.abs(sideways) > Math.abs(travel)) return 'release';
  return scrollsWithDrag(event.target as Element | null, event.currentTarget as Element, travel) ? 'release' : 'drag';
}

/** Whether a scrolling element between `target` and `sheet` can still scroll the way a finger moving `travel` px would take it. */
function scrollsWithDrag(target: Element | null, sheet: Element, travel: number) {
  for (let element = target; element && element !== sheet; element = element.parentElement) {
    const { overflowY } = getComputedStyle(element);
    if (overflowY !== 'auto' && overflowY !== 'scroll') continue;
    const canShowAbove = element.scrollTop > 0;
    const canShowBelow = element.scrollTop + element.clientHeight < element.scrollHeight - 1;
    if (travel > 0 ? canShowAbove : canShowBelow) return true;
  }
  return false;
}

/** The snap whose height is closest to a height in px. */
function nearestSnap(options: SheetSnapOptions, sheetHeight: number) {
  const distanceTo = (index: number) => Math.abs(options.heightAt(index) - sheetHeight);
  let best = 0;
  for (let index = 1; index < options.snapCount; index++) {
    if (distanceTo(index) < distanceTo(best)) best = index;
  }
  return best;
}

/** Arrow keys on the handle raise and lower the sheet, dismissing it below the lowest snap. */
function stepWithArrowKeys(event: KeyboardEvent, snap: Ref<number>, options: SheetSnapOptions) {
  if (event.key === 'ArrowUp') {
    event.preventDefault();
    snap.value = Math.min(options.snapCount - 1, snap.value + 1);
  } else if (event.key === 'ArrowDown') {
    event.preventDefault();
    if (snap.value > 0) snap.value--;
    else options.onDismiss?.();
  }
}
