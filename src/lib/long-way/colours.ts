/** Reads the board's colours from the page's design tokens, so it follows the theme and the viewer's colour ramp. */
import type { BoardColours } from './board';

/** The ramp's stops used from few kinds of food to many. */
const FOOD_STOPS = [1, 2, 3, 4, 5, 6];

/** The board's colours as a style has them. */
export function readColours(style: CSSStyleDeclaration): BoardColours {
  const token = (name: string) => style.getPropertyValue(name).trim();
  return {
    space: token('--bg'),
    sea: token('--surface-2'),
    land: token('--border'),
    line: token('--border'),
    coast: token('--text'),
    ice: token('--map-ice'),
    text: token('--text'),
    accent: token('--accent'),
    food: FOOD_STOPS.map((stop) => token(`--ramp-${stop}`)),
  };
}
