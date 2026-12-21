import { describe, expect, it, vi } from 'vitest';

import { useSheetSnap } from '~/composables/useSheetSnap';

const HEIGHTS = [100, 400, 800];

/** A press on the handle at a screen height, as the composable reads it. */
const pointerAt = (clientY: number) =>
  ({
    clientX: 0,
    clientY,
    pointerId: 1,
    currentTarget: { setPointerCapture: () => undefined },
  }) as unknown as PointerEvent;

/** Presses at one height, drags to another and lets go. */
function drag(sheet: ReturnType<typeof useSheetSnap>, fromY: number, toY: number) {
  sheet.dragEvents.pointerdown(pointerAt(fromY));
  sheet.dragEvents.pointermove(pointerAt(toY));
  sheet.dragEvents.pointerup();
}

/** A click from a pointer, and one from Enter or Space (which reports no click count). */
const CLICK = { detail: 1 } as MouseEvent;
const KEYBOARD_PRESS = { detail: 0 } as MouseEvent;

describe('useSheetSnap', () => {
  it('snaps a drag to the nearest point', () => {
    const sheet = useSheetSnap({ snapCount: 3, initial: 0, heightAt: (index) => HEIGHTS[index]! });
    drag(sheet, 700, 350);
    expect(sheet.snap.value).toBe(1);
    expect(sheet.dragOffset.value).toBe(0);
  });

  it('leaves a sideways move to the browser', () => {
    const sheet = useSheetSnap({ snapCount: 3, initial: 0, heightAt: (index) => HEIGHTS[index]! });
    sheet.dragEvents.pointerdown(pointerAt(700));
    sheet.dragEvents.pointermove({ ...pointerAt(690), clientX: 60 } as PointerEvent);
    expect(sheet.isDragging.value).toBe(false);
    expect(sheet.dragOffset.value).toBe(0);
  });

  it('stays at the lowest point without a way to dismiss', () => {
    const sheet = useSheetSnap({ snapCount: 3, initial: 0, heightAt: (index) => HEIGHTS[index]! });
    drag(sheet, 700, 790);
    expect(sheet.snap.value).toBe(0);
  });

  it('dismisses a sheet dragged well below its lowest point', () => {
    const onDismiss = vi.fn();
    const sheet = useSheetSnap({ snapCount: 3, initial: 0, heightAt: (index) => HEIGHTS[index]!, onDismiss });
    drag(sheet, 700, 790);
    expect(onDismiss).toHaveBeenCalledOnce();
  });

  it('steps up on a tap and wraps round after the highest', () => {
    const sheet = useSheetSnap({ snapCount: 3, initial: 2, heightAt: (index) => HEIGHTS[index]! });
    sheet.onHandleClick(CLICK);
    expect(sheet.snap.value).toBe(0);
  });

  it('steps on a keyboard press even after a drag elsewhere left the drag flag set', () => {
    const sheet = useSheetSnap({ snapCount: 3, initial: 0, heightAt: (index) => HEIGHTS[index]! });
    drag(sheet, 700, 690);
    sheet.snap.value = 0;
    sheet.onHandleClick(KEYBOARD_PRESS);
    expect(sheet.snap.value).toBe(1);
  });

  it('steps with the arrow keys and dismisses below the lowest', () => {
    const onDismiss = vi.fn();
    const sheet = useSheetSnap({ snapCount: 3, initial: 0, heightAt: (index) => HEIGHTS[index]!, onDismiss });
    const press = (key: string) => sheet.onKeydown({ key, preventDefault: () => undefined } as KeyboardEvent);
    press('ArrowUp');
    press('ArrowUp');
    press('ArrowUp');
    expect(sheet.snap.value).toBe(2);
    press('ArrowDown');
    expect(sheet.snap.value).toBe(1);
    press('Enter');
    expect(sheet.snap.value).toBe(1);
    press('ArrowDown');
    press('ArrowDown');
    expect(onDismiss).toHaveBeenCalledOnce();
  });

  it('lets a press that never travels stay a tap, and takes hold of the pointer once it does', () => {
    const capture = vi.fn();
    const at = (clientY: number) =>
      ({ clientX: 0, clientY, pointerId: 1, currentTarget: { setPointerCapture: capture } }) as unknown as PointerEvent;
    const sheet = useSheetSnap({ snapCount: 3, initial: 1, heightAt: (index) => HEIGHTS[index]! });
    sheet.dragEvents.pointerdown(at(500));
    sheet.dragEvents.pointermove(at(502));
    expect(capture).not.toHaveBeenCalled();
    expect(sheet.isDragging.value).toBe(false);
    sheet.dragEvents.pointermove(at(450));
    expect(capture).toHaveBeenCalledOnce();
    expect(sheet.isDragging.value).toBe(true);
    sheet.dragEvents.pointermove(at(440));
    expect(sheet.dragOffset.value).toBe(-60);
    expect(capture).toHaveBeenCalledOnce();
    sheet.dragEvents.pointerup();
  });

  it('ignores moves and releases without a press, and a tap after a drag', () => {
    const sheet = useSheetSnap({ snapCount: 3, initial: 0, heightAt: (index) => HEIGHTS[index]! });
    sheet.dragEvents.pointermove(pointerAt(10));
    sheet.dragEvents.pointerup();
    expect(sheet.dragOffset.value).toBe(0);
    drag(sheet, 700, 350);
    sheet.onHandleClick(CLICK);
    expect(sheet.snap.value).toBe(1);
    drag(sheet, 700, 702);
    sheet.onHandleClick(CLICK);
    expect(sheet.snap.value).toBe(2);
  });
});
