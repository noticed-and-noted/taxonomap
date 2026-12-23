// @vitest-environment jsdom
/** useLazyPanels: panels stay out of the first download, then load as soon as the map has drawn. */
import { createApp, defineComponent, h } from 'vue';
import { useLazyPanels } from '~/composables/useLazyPanels';
import { $viewCheck } from '~/stores/map-messages';

/** Marked as a module, as Vue only then looks for the component in `default`. */
const PANEL_MODULE = { __esModule: true, default: defineComponent(() => () => h('p', 'Panel')) };

/** Mounts a component that shows the Shown panel, with one other left unshown. */
function mountPanels() {
  const loadShown = vi.fn(async () => PANEL_MODULE);
  const loadUnshown = vi.fn(async () => Promise.reject(new Error('offline')));
  const host = document.createElement('div');
  const app = createApp(
    defineComponent(() => {
      const { Shown } = useLazyPanels({ Shown: loadShown, Unshown: loadUnshown });
      return () => h(Shown);
    }),
  );
  app.mount(host);
  return { app, host, loadShown, loadUnshown };
}

const loadFont = vi.fn(async () => Promise.reject(new Error('offline')));
beforeEach(() => Object.defineProperty(document, 'fonts', { value: { load: loadFont }, configurable: true }));
afterEach(() => {
  loadFont.mockClear();
  Reflect.deleteProperty(document, 'fonts');
});

describe('useLazyPanels', () => {
  it('loads a shown panel at once and the rest, with their font, once the map has drawn', async () => {
    const { app, host, loadUnshown } = mountPanels();
    await vi.waitFor(() => expect(host.textContent).toBe('Panel'));
    expect(loadUnshown).not.toHaveBeenCalled();
    expect(loadFont).not.toHaveBeenCalled();

    // A panel or font that fails to load ahead is left for when it is shown.
    $viewCheck.set({ isEmpty: false });
    expect(loadUnshown).toHaveBeenCalledTimes(1);
    expect(loadFont).toHaveBeenCalledTimes(1);
    app.unmount();
  });

  it('loads nothing ahead once unmounted', () => {
    const { app, loadUnshown } = mountPanels();
    app.unmount();
    $viewCheck.set({ isEmpty: false });
    expect(loadUnshown).not.toHaveBeenCalled();
  });
});
