import type { Theme } from './basemaps';

/** @returns The theme currently applied to `<html>`. */
export function currentTheme(): Theme {
  return document.documentElement.dataset['theme'] === 'light' ? 'light' : 'dark';
}

/**
 * Reads tokens as a theme has them, whichever theme the page is in.
 * @param read Takes what it needs from the theme's computed style, which is gone afterwards.
 */
export function readThemeStyle<Value>(theme: Theme, read: (style: CSSStyleDeclaration) => Value): Value {
  const probe = document.createElement('div');
  probe.hidden = true;
  probe.dataset['theme'] = theme;
  document.body.append(probe);
  const value = read(getComputedStyle(probe));
  probe.remove();
  return value;
}

/**
 * Applies a theme, saves it for later visits and announces it with a `themechange` event.
 * @param next The theme to switch to.
 */
export function setTheme(next: Theme): void {
  document.documentElement.dataset['theme'] = next;
  const themeColor = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (themeColor) themeColor.content = themeColor.dataset[next] ?? themeColor.content;
  try {
    localStorage.setItem('theme', next);
  } catch {
    /* storage unavailable: theme applies for this page view only */
  }
  document.dispatchEvent(new CustomEvent('themechange', { detail: next }));
}
