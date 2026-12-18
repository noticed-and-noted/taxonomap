/**
 * Where on the page the tour points: the first laid-out match of a selector.
 */
import { clipBox, type ScreenBox } from './tour';

/** The cell panel: a side panel on wide screens, a bottom sheet on narrow ones. */
export const PANEL_SELECTOR = '.side-panel, .bottom-sheet';

/**
 * The box of the first matching element that is laid out (hidden ones have no size).
 * @param selector A CSS selector, often a list of alternatives.
 * @returns Its box on screen, or null when none is shown.
 */
export function boxOf(selector: string): ScreenBox | null {
  for (const element of document.querySelectorAll(selector)) {
    const rect = element.getBoundingClientRect();
    if (rect.width && rect.height) return { left: rect.left, top: rect.top, width: rect.width, height: rect.height };
  }
  return null;
}

/**
 * The cell panel's species list (each row opens its species), cut to the part the panel shows.
 * @returns Its visible box, or null when the panel or list isn't shown.
 */
export function speciesListBox(): ScreenBox | null {
  const panel = boxOf(PANEL_SELECTOR);
  const list = boxOf('.hex-panel [role="region"][aria-label="Species results"]');
  return panel && list && clipBox(list, panel);
}

/**
 * A part of the open panel, scrolled into view (a phone sheet scrolls its body) and cut to the part the panel shows.
 * @param selector The part's CSS selector.
 * @returns Its visible box, or null when the panel or part isn't shown.
 */
export function panelPartBox(selector: string): ScreenBox | null {
  document.querySelector(selector)?.scrollIntoView({ block: 'nearest' });
  const panel = boxOf(PANEL_SELECTOR);
  const part = boxOf(selector);
  return panel && part && clipBox(part, panel);
}
