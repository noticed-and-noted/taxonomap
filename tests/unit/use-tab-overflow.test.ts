// @vitest-environment jsdom
/** useTabOverflow: a row of tabs tightens when it barely overflows, and scrolls once most of a tab is hidden. */
import { createApp, defineComponent, effectScope, h, nextTick, ref } from 'vue';
import { useTabOverflow } from '~/composables/useTabOverflow';

const ROW_WIDTH = 300;
const TAB_WIDTH = 90;

let resize: (entries: unknown[]) => void;

/** Mounts a row whose tabs overflow it by `hiddenWidth`, the last one chosen, and lets it fit. */
async function mountRow(hiddenWidth: number) {
  const tabList = ref<HTMLElement>();
  let state!: ReturnType<typeof useTabOverflow>;
  const app = createApp(
    defineComponent(() => {
      state = useTabOverflow(tabList, () => []);
      return () => h('div', { ref: tabList }, [h('button', { 'aria-selected': 'true' })]);
    }),
  );
  app.mount(document.createElement('div'));

  const list = tabList.value!;
  const rowWidth = ROW_WIDTH + hiddenWidth;
  let scrollLeft = 0;
  Object.defineProperties(list, {
    // jsdom takes any value; a browser stops at the row's ends.
    scrollLeft: {
      get: () => scrollLeft,
      set: (left: number) => (scrollLeft = Math.min(Math.max(left, 0), list.scrollWidth - ROW_WIDTH)),
    },
    clientWidth: { value: ROW_WIDTH },
    scrollWidth: { get: () => (state.isTight.value ? ROW_WIDTH : rowWidth) },
  });
  Object.defineProperties(list.lastElementChild!, {
    offsetWidth: { value: TAB_WIDTH },
    offsetLeft: { value: rowWidth - TAB_WIDTH },
  });
  resize([{ contentRect: { width: ROW_WIDTH, height: 44 } }]);
  for (let tick = 0; tick < 4; tick++) await nextTick();
  return { ...state, list, app };
}

describe('useTabOverflow', () => {
  beforeEach(() => {
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(callback: typeof resize) {
          resize = callback;
        }
        observe = vi.fn();
        disconnect = vi.fn();
      },
    );
  });
  afterEach(() => vi.unstubAllGlobals());

  it.each([
    { hiddenWidth: 0, isTight: false, isScrolling: false },
    { hiddenWidth: 59, isTight: true, isScrolling: false },
    { hiddenWidth: 60, isTight: false, isScrolling: true },
  ])('with $hiddenWidth of a 90px tab hidden: tight $isTight, scrolling $isScrolling', async (expected) => {
    const row = await mountRow(expected.hiddenWidth);
    expect(row.isTight.value).toBe(expected.isTight);
    expect(row.fadeLeft.value || row.fadeRight.value).toBe(expected.isScrolling);
    row.app.unmount();
  });

  it('brings the chosen tab into view, and moves by the chevrons', async () => {
    const { list, scrollTabs, app } = await mountRow(200);
    expect(list.scrollLeft).toBe(200);
    scrollTabs(-1);
    expect(list.scrollLeft).toBeLessThan(200);
    app.unmount();
  });

  it('does nothing before its row is on the page', async () => {
    const tabs = ref<string[]>([]);
    const scope = effectScope();
    const state = scope.run(() => useTabOverflow(ref(), () => tabs.value))!;
    state.scrollTabs(1);
    state.centreSelected();
    tabs.value = ['Overview'];
    await nextTick();
    await nextTick();
    expect(state.isTight.value).toBe(false);
    scope.stop();
  });
});
