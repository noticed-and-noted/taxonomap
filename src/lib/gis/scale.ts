/** The map's scale bar: a round distance, and how long to draw it. */

/** The longest the bar is drawn, in px. */
const LONGEST_PX = 110;
const ROUND_STARTS = [5, 2, 1];

export interface ScaleBar {
  km: number;
  pixels: number;
}

/** The longest round distance (1, 2 or 5 and noughts) that fits the bar. */
export function scaleBar(kmPerPixel: number): ScaleBar {
  const longest = kmPerPixel * LONGEST_PX;
  const power = 10 ** Math.floor(Math.log10(longest));
  const km = ROUND_STARTS.map((start) => start * power).find((distance) => distance <= longest)!;
  return { km, pixels: km / kmPerPixel };
}
