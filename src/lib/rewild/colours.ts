/** Reads the valley's colours from the page's design tokens, so the scene follows the theme. */

const TOKENS = {
  sky: '--valley-sky',
  sun: '--valley-sun',
  hillBare: '--valley-hill-bare',
  hillLive: '--valley-hill-live',
  groundBare: '--valley-ground-bare',
  groundLive: '--valley-ground-live',
  river: '--valley-river',
  leaf: '--valley-leaf',
  leafPale: '--valley-leaf-pale',
  trunk: '--valley-trunk',
  bloom: '--valley-bloom',
  animal: '--text',
  page: '--bg',
  picked: '--accent',
} as const;

export type ValleyColours = Record<keyof typeof TOKENS, string>;

/** The scene's colours as a style has them. */
export const readColours = (style: CSSStyleDeclaration): ValleyColours =>
  Object.fromEntries(
    Object.entries(TOKENS).map(([name, token]) => [name, style.getPropertyValue(token).trim()]),
  ) as ValleyColours;
