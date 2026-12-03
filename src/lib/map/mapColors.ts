import type { Theme } from '~/lib/basemaps';
import { currentTheme, readThemeStyle } from '~/lib/theme';
import type { MapColors } from './style';

/** The map style's colours in a theme (the page's, if not given), from its tokens (fallbacks match the dark theme). */
export function readMapColors(theme: Theme = currentTheme()): MapColors {
  return readThemeStyle(theme, (style) => {
    const css = (name: string, fallback: string) => style.getPropertyValue(name).trim() || fallback;
    return {
      accent: css('--accent', '#e89141'),
      accentContrast: css('--accent-contrast', '#1d1404'),
      bg: css('--bg', '#0c120f'),
      land: css('--map-land', '#2b3c33'),
      text: css('--text', '#f2ede2'),
    };
  });
}
