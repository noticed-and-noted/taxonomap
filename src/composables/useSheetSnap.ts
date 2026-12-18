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
 * A bottom sheet's snap points: drag its top bar (pointer events, from anywhere on it, buttons included) to the
 * nearest one, tap the handle to step through them, or use the arrow keys. The sheet sets its own height from `snap` less `dragOffset`.
 * @returns The current snap, the live drag offset in px, whether a drag is under way, and the handlers to bind.
 */
export function useSheetSnap(options: SheetSnapOptions) {
  const snap = ref(options.initial);
  const dragOffset = ref(0);
  const isDragging = ref(false);
  let startY = 0;
  let isPressed = false;
  let hasMoved = false;

  /** Starts tracking a press on the top bar; it only becomes a drag once the pointer travels, so taps still click. */
  function onPointerDown(event: PointerEvent) {
    isPressed = true;
    hasMoved = false;
    startY = event.clientY;
  }

  /** Follows the pointer while pressed, taking hold of it (so a button under it gets no click) once it is a drag. */
  function onPointerMove(event: PointerEvent) {
    if (!isPressed) return;
    const travel = event.clientY - startY;
    if (!isDragging.value) {
      if (Math.abs(travel) <= DRAG_THRESHOLD_PX) return;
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
    if (options.onDismiss && sheetHeight < options.heightAt(0) * DISMISS_SHARE) {
      options.onDismiss();
      return;
    }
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
  };

  return { snap, dragOffset, isDragging, dragEvents, onHandleClick, onKeydown };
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
