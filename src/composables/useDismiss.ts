import { onBeforeUnmount, onMounted, type Ref } from 'vue';

/**
 * Closes a menu, as a native one closes: on a press anywhere outside it, or on Escape.
 * @param root The menu's outermost element; presses inside it don't count.
 * @param close Called on either.
 * @param trigger The button that opens it. Escape hands it the focus, which would otherwise be lost with the menu.
 * @param isOutsideIgnored Whether a press outside leaves it open for now (a layer that only its own button closes).
 */
export function useDismiss(
  root: Readonly<Ref<HTMLElement | null | undefined>>,
  close: () => void,
  trigger?: Readonly<Ref<HTMLElement | null | undefined>>,
  isOutsideIgnored: () => boolean = () => false,
): void {
  function closeOnOutside(event: PointerEvent) {
    if (!root.value?.contains(event.target as Node) && !isOutsideIgnored()) close();
  }

  function closeOnEscape(event: KeyboardEvent) {
    if (event.key !== 'Escape') return;

    const isOpen = trigger?.value?.getAttribute('aria-expanded') === 'true';
    if (isOpen && root.value?.contains(document.activeElement)) trigger?.value?.focus();
    close();
  }

  onMounted(() => {
    document.addEventListener('pointerdown', closeOnOutside);
    document.addEventListener('keydown', closeOnEscape);
  });
  onBeforeUnmount(() => {
    document.removeEventListener('pointerdown', closeOnOutside);
    document.removeEventListener('keydown', closeOnEscape);
  });
}
