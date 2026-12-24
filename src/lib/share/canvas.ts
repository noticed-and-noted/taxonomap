/** What the share image's parts are drawn with: fonts and text cut to fit. */
import type { ShareCaption, ShareLayout, ShareTheme } from './compose';

export type Context = CanvasRenderingContext2D;

/** Everything the parts are drawn with; `unit` is a hundredth of the image's width times the UI scale, in px. */
export interface Drawing {
  context: Context;
  caption: ShareCaption;
  theme: ShareTheme;
  unit: number;
  layout: ShareLayout;
}

/** What a part drawn on its own needs, on the share image or any other card. */
export type Brush = Pick<Drawing, 'context' | 'theme' | 'unit'>;

/** A hairline's width, in hundredths of the image's. */
export const HAIRLINE = 0.125;

/** The gap between the bands' cards and the image's edges, in the layout's units. */
export const CARD_GAP = 1.4;

/** The bands' cards' corners, in the layout's units. */
export const MAP_RADIUS = 0.8;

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

/** The least text shrinks to, as a share of its size, before it is cut short instead. */
const MIN_FITTED_SCALE = 0.7;

/**
 * Sets the context's font to `fontAt` the largest size, down to a floor, at which `text` fits `maxWidth`, so it
 * shrinks before `fitText` cuts it short.
 */
export function setFittedFont(
  context: Context,
  text: string,
  maxWidth: number,
  { size, fontAt }: { size: number; fontAt: (size: number) => string },
) {
  context.font = fontAt(fittedSize(context, text, maxWidth, { size, minScale: MIN_FITTED_SCALE, fontAt }));
}

/** The text, cut short with an ellipsis if it is wider than `maxWidth`. */
export function fitText(context: Context, text: string, maxWidth: number): string {
  if (context.measureText(text).width <= maxWidth) return text;
  let fitted = text;
  while (fitted && context.measureText(`${fitted}…`).width > maxWidth) fitted = fitted.slice(0, -1);
  return `${fitted.trimEnd()}…`;
}
