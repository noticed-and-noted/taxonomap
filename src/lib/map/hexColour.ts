/** Reads the `#rgb` and `#rrggbb` colours of the design tokens, for the layers drawn on the graphics card. */

/** Red, green and blue, from 0 to 1. */
export type Rgb = readonly [red: number, green: number, blue: number];

/** The parts of a `#rgb` or `#rrggbb` colour. */
export function parseHexColour(colour: string): Rgb {
  const whole = colour.length === '#rgb'.length ? colour.replace(/[^#]/g, '$&$&') : colour;
  const channel = (at: number) => parseInt(whole.slice(at, at + 2), 16) / 255;
  return [channel(1), channel(3), channel(5)];
}
