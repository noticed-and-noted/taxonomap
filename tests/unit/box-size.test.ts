// @vitest-environment jsdom
import { createApp, defineComponent, h, nextTick, ref } from 'vue';

import { useBoxSize } from '~/composables/useBoxSize';

describe('useBoxSize', () => {
  let report: (entries: unknown[]) => void;
  const observe = vi.fn();
  const disconnect = vi.fn();

  beforeEach(() => {
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(callback: typeof report) {
          report = callback;
        }
        observe = observe;
        disconnect = disconnect;
      },
    );
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  function mountBox(hasBox: boolean) {
    const box = ref<HTMLElement>();
    let size!: ReturnType<typeof useBoxSize>;
    const app = createApp(
      defineComponent(() => {
        size = useBoxSize(box);
        return () => h('div', hasBox ? { ref: box } : {});
      }),
    );
    app.mount(document.createElement('div'));
    return { app, size };
  }

  it('follows the element’s content size until it goes', async () => {
    const { app, size } = mountBox(true);
    expect([size.width.value, size.height.value]).toEqual([0, 0]);
    report([{ contentRect: { width: 376, height: 230 } }]);
    report([]);
    await nextTick();
    expect([size.width.value, size.height.value]).toEqual([376, 230]);
    expect(observe).toHaveBeenCalledTimes(1);
    app.unmount();
    expect(disconnect).toHaveBeenCalled();
  });

  it('watches nothing without an element', () => {
    mountBox(false).app.unmount();
    expect(observe).not.toHaveBeenCalled();
  });
});
