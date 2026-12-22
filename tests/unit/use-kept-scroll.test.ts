// @vitest-environment jsdom
/** useKeptScroll: a list shown again goes back to where it was, loading the pages it had first. */
import { createApp, defineComponent, h, nextTick, reactive, ref } from 'vue';
import { useKeptScroll } from '~/composables/useKeptScroll';

const PAGE = 20;

/** Mounts a list; each page `loadMore` asks for arrives when `finishPage` is called. */
function mountList(listKey: string, { rows = PAGE, hasMore = true, hasScroller = true } = {}) {
  const scrollBox = hasScroller ? document.createElement('div') : undefined;
  const state = reactive({ rows, hasMore, isLoadingMore: false });
  const loadMore = vi.fn(() => void (state.isLoadingMore = true));
  const finishPage = async () => {
    state.rows += PAGE;
    await nextTick();
    state.isLoadingMore = false;
    await nextTick();
  };
  const app = createApp(
    defineComponent({
      setup() {
        useKeptScroll({
          scroller: ref(scrollBox),
          listKey: () => listKey,
          rowCount: () => state.rows,
          hasMore: () => state.hasMore,
          isLoadingMore: () => state.isLoadingMore,
          loadMore,
        });
        return () => h('div');
      },
    }),
  );
  app.mount(document.createElement('div'));
  return { app, scrollBox: scrollBox!, state, loadMore, finishPage };
}

/** Shows a list of three pages scrolled down, then leaves it. */
function leaveScrolled(listKey: string) {
  const { app, scrollBox } = mountList(listKey, { rows: 3 * PAGE });
  scrollBox.scrollTop = 900;
  app.unmount();
}

describe('useKeptScroll', () => {
  it('loads the pages the list had, then goes back to its place', async () => {
    leaveScrolled('cell A');
    const { scrollBox, state, loadMore, finishPage } = mountList('cell A', { rows: 0 });
    expect(loadMore).not.toHaveBeenCalled();
    state.rows = PAGE;
    await nextTick();
    expect(loadMore).toHaveBeenCalledTimes(1);
    await finishPage();
    expect(loadMore).toHaveBeenCalledTimes(2);
    expect(scrollBox.scrollTop).toBe(0);
    await finishPage();
    expect(loadMore).toHaveBeenCalledTimes(2);
    expect(scrollBox.scrollTop).toBe(900);
  });

  it('goes back as far as it can when a page fails', async () => {
    leaveScrolled('cell G');
    const { scrollBox, state, loadMore } = mountList('cell G');
    Object.assign(state, { hasMore: false, isLoadingMore: false });
    await nextTick();
    expect(loadMore).toHaveBeenCalledTimes(1);
    expect(scrollBox.scrollTop).toBe(900);
  });

  it('goes back as far as the rows allow when there are no more to load', () => {
    leaveScrolled('cell B');
    expect(mountList('cell B', { hasMore: false }).scrollBox.scrollTop).toBe(900);
  });

  it('starts another list at its top', () => {
    leaveScrolled('cell C');
    expect(mountList('cell D', { rows: 3 * PAGE }).scrollBox.scrollTop).toBe(0);
  });

  it('keeps nothing from a list whose rows never showed', () => {
    leaveScrolled('cell E');
    mountList('cell F', { hasScroller: false }).app.unmount();
    expect(mountList('cell E', { rows: 3 * PAGE }).scrollBox.scrollTop).toBe(900);
  });
});
