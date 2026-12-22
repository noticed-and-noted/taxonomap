// @vitest-environment jsdom
/** useKeptScroll: a list shown again goes back to where it was, loading the pages it had first. */
import { createApp, defineComponent, h, nextTick, reactive, ref } from 'vue';
import { useKeptScroll } from '~/composables/useKeptScroll';

const PAGE = 20;

/** Mounts a list; its pages arrive when `loadMore` is called. */
function mountList(listKey: string, { rows = PAGE, hasMore = true, hasScroller = true } = {}) {
  const scrollBox = hasScroller ? document.createElement('div') : undefined;
  const state = reactive({ rows, hasMore });
  const loadMore = vi.fn(() => (state.rows += PAGE));
  const app = createApp(
    defineComponent({
      setup() {
        useKeptScroll({
          scroller: ref(scrollBox),
          listKey: () => listKey,
          rowCount: () => state.rows,
          canLoadMore: () => state.hasMore,
          loadMore,
        });
        return () => h('div');
      },
    }),
  );
  app.mount(document.createElement('div'));
  return { app, scrollBox: scrollBox!, state, loadMore };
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
    const { scrollBox, state, loadMore } = mountList('cell A', { rows: 0 });
    expect(loadMore).not.toHaveBeenCalled();
    state.rows = PAGE;
    await nextTick();
    await nextTick();
    expect(loadMore).toHaveBeenCalledTimes(2);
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
