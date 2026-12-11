import { ref, type Ref } from 'vue';
import { useDismiss } from './useDismiss';

/**
 * A header dropdown that opens on hover with a mouse, and on a click or tap (touch screens have no hover) or the
 * keyboard. It closes as the mouse leaves, focus leaves, on Escape or on a press elsewhere.
 * Bind `rootEvents` on the outermost element and `triggerEvents` on its button.
 * @param root The menu's outermost element.
 * @param trigger The button that opens it, which gets focus back after a pick.
 * @returns The open state and the event handlers for each element.
 */
export function useHoverMenu(
  root: Readonly<Ref<HTMLElement | null | undefined>>,
  trigger: Readonly<Ref<HTMLButtonElement | null | undefined>>,
) {
  const isOpen = ref(false);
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

  useDismiss(root, () => (isOpen.value = false), trigger);

  return { isOpen, rootEvents, triggerEvents, closeToTrigger };
}
