import { ref } from 'vue';
import { useDismiss } from './useDismiss';

/**
 * A header dropdown that opens on hover with a mouse, and on a click or tap (touch screens have no hover) or the
 * keyboard. It closes as the mouse leaves, focus leaves, on Escape or on a press elsewhere.
 * Bind `rootEvents` on the outermost element (with `ref="root"`) and `triggerEvents` on its button.
 * @returns The open state, the refs to bind and the event handlers for each.
 */
export function useHoverMenu() {
  const isOpen = ref(false);
  const root = ref<HTMLElement>();
  const trigger = ref<HTMLButtonElement>();
  /** Whether the last press came from a mouse, which has already opened the menu by hovering. */
  let isMousePress = false;

  /** Closes the menu and hands focus back to its button, as after a pick. */
  function closeToTrigger() {
    isOpen.value = false;
    trigger.value?.focus();
  }

  const rootEvents = {
    pointerenter: (event: PointerEvent) => {
      if (event.pointerType === 'mouse') isOpen.value = true;
    },
    pointerleave: (event: PointerEvent) => {
      if (event.pointerType === 'mouse') isOpen.value = false;
    },
    // Tabbing past never leaves it hanging open.
    focusout: (event: FocusEvent) => {
      if (!root.value?.contains(event.relatedTarget as Node)) isOpen.value = false;
    },
  };

  const triggerEvents = {
    pointerdown: (event: PointerEvent) => {
      isMousePress = event.pointerType === 'mouse';
    },
    // A mouse click keeps open the menu its hover opened, rather than toggling it shut.
    click: () => {
      isOpen.value = isMousePress || !isOpen.value;
      isMousePress = false;
    },
  };

  useDismiss(root, () => (isOpen.value = false));

  return { isOpen, root, trigger, rootEvents, triggerEvents, closeToTrigger };
}
