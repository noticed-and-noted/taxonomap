/** What the share image's parts are drawn with: fonts, text cut to fit, and the surface behind each card. */
import type { ShareCaption, ShareLayout, ShareTheme } from './compose';
import type { Box } from './speciesPanel';

export type Context = CanvasRenderingContext2D;

/** Everything the parts are drawn with; `unit` is a hundredth of the image's width times the UI scale, in px. */
export interface Drawing {
  context: Context;
  caption: ShareCaption;
  theme: ShareTheme;
  unit: number;
  layout: ShareLayout;
  /** Where the lead photo was last drawn, from the panel's top left; set as the panel draws. */
  leadPhoto?: Box;
}

/** A hairline's width, in hundredths of the image's. */
export const HAIRLINE = 0.125;
const CARD_RADIUS = 1.33;

/** A canvas font string. */
export const font = (family: string, sizePx: number, style = '') => `${style} ${sizePx}px ${family}`.trim();

/**
 * The size, in `fontAt`'s units, at which `text` fits `maxWidth`: smaller for long text, down to `minScale` of `size`,
 * past which it is left to be cut short.
 */
export function fittedSize(
  context: Context,
  text: string,
  maxWidth: number,
  { size, minScale, fontAt }: { size: number; minScale: number; fontAt: (size: number) => string },
): number {
  context.font = fontAt(size);
  const fullWidth = context.measureText(text).width;
  if (fullWidth <= maxWidth) return size;
  return Math.max(size * minScale, (size * maxWidth) / fullWidth);
}

/** The text, cut short with an ellipsis if it is wider than `maxWidth`. */
export function fitText(context: Context, text: string, maxWidth: number): string {
  if (context.measureText(text).width <= maxWidth) return text;
  let fitted = text;
  while (fitted && context.measureText(`${fitted}…`).width > maxWidth) fitted = fitted.slice(0, -1);
  return `${fitted.trimEnd()}…`;
}

/** The text's words on as many lines as `maxWidth` needs. */
export function wrapText(context: Context, text: string, maxWidth: number): string[] {
  const lines: string[] = [];
  for (const word of text.split(' ')) {
    const last = lines.at(-1);
    const longer = last === undefined ? word : `${last} ${word}`;
    if (last !== undefined && context.measureText(longer).width <= maxWidth) lines[lines.length - 1] = longer;
    else lines.push(word);
  }
  return lines;
}

/** A surface with a hairline border, `width` by `height` px, its top left at the origin. */
export function drawSurface({ context, theme, unit }: Drawing, width: number, height: number) {
  context.beginPath();
  context.roundRect(0, 0, width, height, CARD_RADIUS * unit);
  context.fillStyle = theme.surface;
  context.fill();
  context.strokeStyle = theme.border;
  context.lineWidth = Math.max(1, HAIRLINE * unit);
  context.stroke();
}
