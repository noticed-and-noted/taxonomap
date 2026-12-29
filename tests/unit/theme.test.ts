// @vitest-environment jsdom
/** The light/dark theme: what is applied, saved and announced. */
import { currentTheme, readThemeStyle, setTheme } from '~/lib/theme';
import { readMapColors } from '~/lib/map/mapColors';
import { memoryStorage } from './helpers/storage';

beforeEach(() => {
  vi.stubGlobal('localStorage', memoryStorage());
  delete document.documentElement.dataset['theme'];
});
afterEach(() => vi.unstubAllGlobals());

describe('theme', () => {
  it('is dark unless <html> says light', () => {
    expect(currentTheme()).toBe('dark');
    document.documentElement.dataset['theme'] = 'light';
    expect(currentTheme()).toBe('light');
  });

  it("reads either theme's tokens without changing the page's", () => {
    const style = document.createElement('style');
    style.textContent = ":root, [data-theme='dark'] { --bg: black } [data-theme='light'] { --bg: white }";
    document.head.append(style);
    document.documentElement.dataset['theme'] = 'light';
    const readBackground = (tokens: CSSStyleDeclaration) => tokens.getPropertyValue('--bg').trim();
    expect(readThemeStyle('dark', readBackground)).toBe('black');
    expect(readThemeStyle('light', readBackground)).toBe('white');
    expect(currentTheme()).toBe('light');
    expect(document.body.children).toHaveLength(0);
    style.remove();
  });

  it("gives the map's colours from the tokens, or the dark theme's where there are none", () => {
    document.documentElement.style.setProperty('--accent', ' #a45710 ');
    expect(readMapColors()).toMatchObject({ accent: '#a45710', bg: '#0c120f', land: '#2b3c33' });
    document.documentElement.style.removeProperty('--accent');
  });

  it('gives Dots a black map with a coast and dimmer names in the dark theme only', () => {
    const colors = readMapColors('dark', { isDots: true, hasNames: true });
    expect(colors).toMatchObject({ bg: '#000000', land: '#080d0a', coast: '#2b3c33', nameOpacity: 0.75 });
    expect(readMapColors('light', { isDots: true, hasNames: true })).toEqual(readMapColors('light'));
    const usual = readMapColors('dark', { isDots: false, hasNames: true });
    expect(usual).toEqual(readMapColors('dark'));
    expect(readMapColors('dark', { isDots: false, hasNames: false })).toEqual({ ...usual, hasNames: false });
  });

  it('applies, saves and announces a new theme', () => {
    const heard = vi.fn();
    document.addEventListener('themechange', heard);
    setTheme('light');
    expect(currentTheme()).toBe('light');
    expect(localStorage.getItem('theme')).toBe('light');
    expect((heard.mock.calls[0]![0] as CustomEvent).detail).toBe('light');
    document.removeEventListener('themechange', heard);
  });

  it('sets the browser bar colour for the theme, keeping it when the theme has none', () => {
    const meta = document.createElement('meta');
    meta.name = 'theme-color';
    meta.content = '#0c120f';
    meta.dataset['light'] = '#f5efe3';
    document.head.append(meta);
    setTheme('light');
    expect(meta.content).toBe('#f5efe3');
    setTheme('dark');
    expect(meta.content).toBe('#f5efe3');
    meta.remove();
  });

  it('still applies the theme when storage is blocked', () => {
    vi.stubGlobal('localStorage', {
      setItem: () => {
        throw new DOMException('blocked', 'SecurityError');
      },
    });
    setTheme('light');
    expect(currentTheme()).toBe('light');
  });
});
