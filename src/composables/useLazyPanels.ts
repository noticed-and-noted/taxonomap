import { defineAsyncComponent, onBeforeUnmount, onMounted, type Component } from 'vue';
import { afterMapDrawn } from '~/lib/after-map';

/** What the panels' headings are set in. */
const PANEL_FONTS = ['1em "Source Serif 4 Variable"'];

type PanelLoader = () => Promise<{ default: Component }>;

/**
 * Components that load when first shown, or ahead of that once the map has drawn, so opening one doesn't wait.
 * @param loaders Each component's dynamic import, by name.
 */
export function useLazyPanels<Loaders extends Record<string, PanelLoader>>(loaders: Loaders) {
  let cancelWait: (() => void) | undefined;

  /** Fetches every panel; one that fails is asked for again when it is shown. */
  const loadAhead = () => {
    Object.values(loaders).forEach((load) => void load().catch(() => undefined));
    // The map page doesn't preload it.
    PANEL_FONTS.forEach((font) => void document.fonts.load(font).catch(() => undefined));
  };

  onMounted(() => (cancelWait = afterMapDrawn(loadAhead)));
  onBeforeUnmount(() => cancelWait?.());

  const panels = Object.entries(loaders).map(([name, load]) => [name, defineAsyncComponent(load)]);
  return Object.fromEntries(panels) as { [Name in keyof Loaders]: Awaited<ReturnType<Loaders[Name]>>['default'] };
}
