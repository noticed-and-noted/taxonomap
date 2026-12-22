import { onBeforeUnmount, watch, type Ref } from 'vue';

/** Where a list was scrolled to when it was last left, and how many rows it had loaded by then. */
interface KeptPlace {
  listKey: string;
  top: number;
  rowCount: number;
}

/** What `useKeptScroll` needs of its list. */
export interface KeptScrollOptions {
  /** The box the rows scroll in, once it is on the page. */
  scroller: Readonly<Ref<HTMLElement | undefined>>;
  /** Names the list's data, so a place is only gone back to in the list it was kept from. */
  listKey: () => string;
  rowCount: () => number;
  /** Whether there is another page to ask for (not once one has failed). */
  hasMore: () => boolean;
  isLoadingMore: () => boolean;
  loadMore: () => void;
}

let kept: KeptPlace | null = null;

/**
 * Puts a paged list back where it was scrolled to when it is shown again (coming back from a species' About, say),
 * loading the pages it had first.
 */
export function useKeptScroll(options: KeptScrollOptions): void {
  const { scroller, listKey, rowCount, hasMore, isLoadingMore, loadMore } = options;
  let place = kept;

  /** Loads the next missing page, or scrolls to the place once the rows reach it. */
  function goBack() {
    if (!place || !scroller.value || rowCount() === 0 || listKey() !== place.listKey) return;
    if (rowCount() < place.rowCount) {
      if (isLoadingMore()) return;
      if (hasMore()) return loadMore();
    }
    scroller.value.scrollTop = place.top;
    place = null;
  }

  watch([scroller, rowCount, hasMore, isLoadingMore, listKey], goBack, { immediate: true, flush: 'post' });
  onBeforeUnmount(() => {
    if (scroller.value) kept = { listKey: listKey(), top: scroller.value.scrollTop, rowCount: rowCount() };
  });
}
