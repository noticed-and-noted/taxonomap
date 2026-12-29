import type { Theme } from '~/lib/basemaps';
import { currentTheme, readThemeStyle } from '~/lib/theme';
import type { MapColors } from './style';

/** What Dots changes in the map's colours. */
export interface MapLook {
  /** In the dark theme, near-black land and sea with a faint coast, and names dim enough to sit over the light. */
  isDots: boolean;
  hasNames: boolean;
}

const DIM_NAME_OPACITY = 0.75;

/**
 * The map style's colours in a theme (the page's, if not given), from its tokens (fallbacks match the dark theme).
 * @param look What Dots changes, while it draws the map.
 */
export function readMapColors(theme: Theme = currentTheme(), look?: MapLook): MapColors {
  const isNight = Boolean(look?.isDots) && theme === 'dark';
  return readThemeStyle(theme, (style) => {
    const css = (name: string, fallback: string) => style.getPropertyValue(name).trim() || fallback;
    return {
      accent: css('--accent', '#e89141'),
      accentContrast: css('--accent-contrast', '#1d1404'),
      bg: isNight ? css('--night', '#000000') : css('--bg', '#0c120f'),
      land: isNight ? css('--night-land', '#080d0a') : css('--map-land', '#2b3c33'),
      text: css('--text', '#f2ede2'),
      ...(isNight && { coast: css('--night-coast', '#2b3c33'), nameOpacity: DIM_NAME_OPACITY }),
      ...(look?.hasNames === false && { hasNames: false }),
    };
  });
}
