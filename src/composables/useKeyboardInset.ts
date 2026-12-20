import { onBeforeUnmount, onMounted, ref } from 'vue';

/**
 * How far the on-screen keyboard reaches up from the bottom of the layout viewport, in px: 0 while it is down.
 * Phones overlay the keyboard rather than shrinking the page, so a bottom sheet lifts itself by this much to keep its
 * search box and list in sight. Read from `visualViewport`, which shrinks (and may pan) as the keyboard opens.
 * @returns The inset, kept current while the component is mounted.
 */
export function useKeyboardInset() {
  const inset = ref(0);

  function measure(event: Event) {
    const viewport = event.target as VisualViewport;
    const keyboardTop = viewport.offsetTop + viewport.height;
    inset.value = Math.max(0, Math.round(window.innerHeight - keyboardTop));
  }

  onMounted(() => {
    window.visualViewport?.addEventListener('resize', measure);
    window.visualViewport?.addEventListener('scroll', measure);
  });
  onBeforeUnmount(() => {
    window.visualViewport?.removeEventListener('resize', measure);
    window.visualViewport?.removeEventListener('scroll', measure);
  });

  return inset;
}
