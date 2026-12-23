/** Which of a list's rows are on screen, so only those are looked up. */
import { nextTick, onScopeDispose, ref, watch, type Ref } from 'vue';
import { debounce } from '~/lib/util/debounce';

/** How long scrolling must pause before rows in view are looked up. */
const SETTLE_MS = 150;
/** Rows this far below the fold count as in view, so they're ready as they scroll in. */
const MARGIN = '0px 0px 120px 0px';

/**
 * @param rows The rows listed: a change looks at the page again.
 * @param list The element that holds the rows, each with its species key in `data-key`.
 * @returns The keys of the rows in view, once scrolling pauses, so rows flicked past aren't among them.
 */
export function useRowsInView(rows: () => unknown, list: () => HTMLElement | undefined): Readonly<Ref<Set<number>>> {
  const inView = ref(new Set<number>());
  const settle = debounce((keys: Set<number>) => (inView.value = keys), SETTLE_MS);
  let intersecting = new Set<number>();
  let observer: IntersectionObserver | undefined;

  /** Notes rows coming on and off screen. */
  function onIntersect(entries: IntersectionObserverEntry[]) {
    for (const entry of entries) {
      const key = Number((entry.target as HTMLElement).dataset['key']);
      if (entry.isIntersecting) intersecting.add(key);
      else intersecting.delete(key);
    }
    settle(new Set(intersecting));
  }

  /** Watches the rows now on the page. */
  function observeRows() {
    observer?.disconnect();
    observer ??= new IntersectionObserver(onIntersect, { rootMargin: MARGIN });
    intersecting = new Set();
    for (const row of list()?.querySelectorAll('li[data-key]') ?? []) observer.observe(row);
  }

  watch([rows, list], () => void nextTick(observeRows), { immediate: true });
  onScopeDispose(() => {
    observer?.disconnect();
    settle.cancel();
  });

  return inView;
}
