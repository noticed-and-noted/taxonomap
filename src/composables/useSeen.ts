/** Notes the first time an element comes near the screen, so what it shows can load only then. */
import { onScopeDispose, ref, watch, type Ref } from 'vue';

/** How far off the screen counts as near, so a section is often ready as it scrolls in. */
const NEARBY_MARGIN = '200px';

/**
 * @param element The element to watch, once it is on the page.
 * @returns Whether it has been near the screen; it stays true after.
 */
export function useSeen(element: Readonly<Ref<Element | undefined>>): Readonly<Ref<boolean>> {
  const isSeen = ref(false);
  let observer: IntersectionObserver | undefined;

  watch(
    element,
    (current) => {
      observer?.disconnect();
      if (!current || isSeen.value) return;
      observer = new IntersectionObserver(
        (entries) => {
          if (!entries.some((entry) => entry.isIntersecting)) return;
          isSeen.value = true;
          observer?.disconnect();
        },
        { rootMargin: NEARBY_MARGIN },
      );
      observer.observe(current);
    },
    { immediate: true, flush: 'post' },
  );
  onScopeDispose(() => observer?.disconnect());

  return isSeen;
}
