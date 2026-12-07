/**
 * Draws the image the share card saves: the map, rendered flat at the image's size, under a card at the top left with
 * the logo, the title and what the map shows, the legend on a card at the bottom left and the credits on the map at
 * the bottom right. The species panel, when asked for, stands down the right side in landscape and along the bottom in
 * square and portrait, and the rest keeps clear. Sizes are in hundredths of the image's width, so a shape reads alike
 * at any size. Text is sized for a phone's feed, where an image is about 390 px wide; landscape, with less height to
 * spare, is tighter.
 */
import type { Theme } from '~/lib/basemaps';
import { readThemeStyle } from '~/lib/theme';
import { LOCKUP } from '~/lib/wordmark';
import { cellsLegend } from './cellsLegend';
import { drawSurface, fitText, fittedSize, font, HAIRLINE, wrapText, type Context, type Drawing } from './canvas';
import type { ShareRecord } from './record';
import {
  drawLoneSpecies,
  drawRecordPanel,
  recordTrayHeight,
  drawSpeciesPanel,
  drawSpeciesTray,
  type Box,
  type PanelSpecies,
  type SpeciesPanelLayout,
} from './speciesPanel';

/** The shapes on offer: landscape fits link previews, square and portrait fit social feeds. */
export const SHARE_SHAPES = {
  landscape: { width: 1200, height: 630 },
  square: { width: 1080, height: 1080 },
  portrait: { width: 1080, height: 1350 },
} as const;

export type ShareShape = keyof typeof SHARE_SHAPES;

export const SHARE_SHAPE_NAMES = Object.keys(SHARE_SHAPES) as ShareShape[];

/** The resolutions on offer. A GIF grows less than a still, as each of its frames does. */
export const SHARE_RESOLUTIONS = {
  standard: { stillScale: 1, gifLongSide: 800 },
  high: { stillScale: 2, gifLongSide: 1200 },
} as const;

export type ShareResolution = keyof typeof SHARE_RESOLUTIONS;

export const SHARE_RESOLUTION_NAMES = Object.keys(SHARE_RESOLUTIONS) as ShareResolution[];

/** The sizes on offer for what floats over the map, as multiples of the layout's own. */
export const SHARE_UI_SCALES = { small: 0.8, medium: 1, large: 1.2 } as const;

export type ShareUiScale = keyof typeof SHARE_UI_SCALES;

export const SHARE_UI_SCALE_NAMES = Object.keys(SHARE_UI_SCALES) as ShareUiScale[];

export interface ImageSize {
  width: number;
  height: number;
}

/** A colour bar with a word at each end: the density ramp, or Spread's cells recorded before and new. */
export interface ShareLegend {
  title: string;
  colours: readonly string[];
  /** One for each colour. */
  labels: readonly string[];
  /** Two labels of words, at the bar's ends; left out for numbers, under every other colour as on the map's legend. */
  hasEndLabels?: boolean;
  /** Each colour's share of the bar; left out for equal shares. */
  widths?: readonly number[];
}

export interface ShareCaption {
  title: string;
  /** The title is a scientific name, so it is set in italic. */
  italicTitle?: boolean | undefined;
  /** The scientific name, set in italic after the title when the title is a common name. */
  scientificName?: string | undefined;
  subtitle: string;
  /** The month or year a GIF frame shows, written large on a pill under the title card. */
  stepLabel?: string | undefined;
  /** Analyse's species: its photo, names and years, drawn in the panel's place; the title card then holds the logo alone. */
  featured?: ShareRecord | undefined;
  /** A GIF frame's timeline, as bars beside Analyse's species along the bottom. */
  timeline?: ShareTimelineBars | undefined;
  legend: ShareLegend | null;
  /** The area's top species, most-recorded first, for the species panel (nulls while they load); none draws no panel. */
  species?: readonly PanelSpecies[] | undefined;
  /** The record open in Explore's list, drawn in the species panel's place. */
  record?: ShareRecord | undefined;
  /** A record is still loading into the panel: the card holds the logo alone already, so its title doesn't flash up. */
  isRecordLoading?: boolean | undefined;
  /**
   * The filter picks one species, so the panel holds it alone, on a card its photo and names fill: in the bottom right corner
   * in landscape and square, along the bottom in portrait.
   */
  isLoneSpecies?: boolean | undefined;
  /** How large it is all drawn; medium if left out. */
  uiScale?: ShareUiScale | undefined;
  /** The basemap's credit; GBIF's and the site's are always added. */
  credit: string;
}

/** A bar of a GIF's timeline: a month's or year's value, of which `fresh` is Spread's newly recorded cells. */
export interface TimelineBar {
  value: number;
  fresh: number;
  /** Written under the bar: a month's letter, or the first and last years. */
  label?: string | undefined;
}

/** A GIF's timeline as bars, and the one its frame shows. */
export interface ShareTimelineBars {
  bars: readonly TimelineBar[];
  /** The bars are still being counted: they show as still skeleton blocks. */
  isLoading?: boolean | undefined;
  current: number;
  /** Spread by first record: each bar its new cells on those recorded before. */
  isStacked: boolean;
  /** Spread counts each year alone, so a bar's cells are those recorded that year, not every one so far. */
  isYearOnly: boolean;
}

/** What the panel beside the map shows: the top species, or a record. */
export type SharePanel = Pick<ShareCaption, 'species' | 'record' | 'isLoneSpecies'>;

/** What the panel draws in the top species' place: Explore's open record, or Analyse's species. */
const panelSubject = (caption: ShareCaption) => caption.record ?? caption.featured;

/** The image's colours and fonts, read from the page's tokens. */
export interface ShareTheme {
  bg: string;
  surface: string;
  border: string;
  text: string;
  muted: string;
  subtle: string;
  accent: string;
  leaf: string;
  /** A timeline bar, a Spread bar's cells recorded before and its new ones, as on the Analyse panel's charts. */
  bar: string;
  barBefore: string;
  barNew: string;
  sans: string;
  serif: string;
}

const THEME_TOKENS: Record<keyof ShareTheme, string> = {
  bg: '--bg',
  surface: '--surface',
  border: '--border',
  text: '--text',
  muted: '--text-muted',
  subtle: '--text-subtle',
  accent: '--accent',
  leaf: '--leaf',
  bar: '--ramp-4',
  barBefore: '--ramp-2',
  barNew: '--spread-new',
  sans: '--font-sans',
  serif: '--font-serif',
};

/** @returns A theme's colours and fonts, from its tokens. */
export function readShareTheme(theme: Theme): ShareTheme {
  return readThemeStyle(theme, (style) => {
    const entries = Object.entries(THEME_TOKENS).map(([key, token]) => [key, style.getPropertyValue(token).trim()]);
    return Object.fromEntries(entries) as ShareTheme;
  });
}

/**
 * A size scaled so its longer side is `longSide`.
 * @returns The scaled size, in whole pixels.
 */
export function scaledSize(size: ImageSize, longSide: number): ImageSize {
  const scale = longSide / Math.max(size.width, size.height);
  return { width: Math.round(size.width * scale), height: Math.round(size.height * scale) };
}

/** The size an image is made at: a still at its shape's own size or a multiple, a GIF smaller so it can be sent. */
export function imageSize(shape: ShareShape, resolution: ShareResolution, isGif: boolean): ImageSize {
  const size = SHARE_SHAPES[shape];
  const { stillScale, gifLongSide } = SHARE_RESOLUTIONS[resolution];
  return scaledSize(size, isGif ? gifLongSide : Math.max(size.width, size.height) * stillScale);
}

/** A line of text: its size and its baseline from the top of what holds it. */
interface Line {
  size: number;
  baseline: number;
}

/** Where everything sits, in hundredths of the image's width (at the medium scale). */
export interface ShareLayout {
  /** The space between the image's edges and what floats over it. */
  inset: number;
  /** The space under the containers at the image's foot: more than the inset where the credits go below them. */
  bottomInset: number;
  /** The width the title and the legend share. */
  contentWidth: number;
  /** The title card: its lines from its top and left, and the space beside and below them. */
  card: { pad: number; textLeft: number; title: Line; meta: Line };
  logoWidth: number;
  /** The credits: their text size and the space under their last line. */
  credit: { size: number; bottom: number };
  legend: { top: number; width: number; textSize: number; swatchTop: number; swatchHeight: number; labelTop: number };
  /** The legend's card's height. */
  legendHeight: number;
  panel: SpeciesPanelLayout;
}

const WIDE_LAYOUT: ShareLayout = {
  inset: 2.5,
  bottomInset: 2.5,
  contentWidth: 95,
  card: { pad: 1.7, textLeft: 22.1, title: { size: 3.2, baseline: 3.8 }, meta: { size: 1.9, baseline: 6.6 } },
  logoWidth: 17,
  credit: { size: 1.35, bottom: 2.5 },
  legend: { top: 0.9, width: 19, textSize: 1.2, swatchTop: 1.7, swatchHeight: 1.1, labelTop: 4.2 },
  legendHeight: 6.1,
  panel: {
    isAlongBottom: false,
    width: 26,
    pad: 1.2,
    gap: 1,
    maxThumb: 5.2,
    lead: { textHeight: 5.4, name: 2.2, records: 1.4, credit: 1.1 },
    row: { name: 1.6, records: 1.2, credit: 1.05 },
  },
};
/** Square and portrait. */
const TALL_LAYOUT: ShareLayout = {
  inset: 3,
  bottomInset: 3,
  contentWidth: 94,
  card: { pad: 2.3, textLeft: 30.9, title: { size: 4.6, baseline: 5.3 }, meta: { size: 2.6, baseline: 9.2 } },
  logoWidth: 24,
  credit: { size: 1.7, bottom: 3 },
  legend: { top: 1.3, width: 29, textSize: 1.7, swatchTop: 2.3, swatchHeight: 1.4, labelTop: 5.5 },
  legendHeight: 8.1,
  panel: {
    isAlongBottom: true,
    width: 94,
    pad: 1.6,
    gap: 1.2,
    maxThumb: 8,
    lead: { textHeight: 8, name: 3.3, records: 2.1, credit: 1.6 },
    row: { name: 2.4, records: 1.8, credit: 1.5 },
  },
};

/** The space between the species panel and what it stands beside. */
const PANEL_GAP = 2;
/** The species panel's height along the bottom. */
const BOTTOM_PANEL_HEIGHT = 37;
/** Analyse's species tray along the bottom, its names beside its photo. */
const TRAY_HEIGHT = 17;

/** The panel stands where the credits would be, so they go below it and the legend. */
const WIDE_SPECIES_LAYOUT: ShareLayout = {
  ...WIDE_LAYOUT,
  bottomInset: 4,
  credit: { ...WIDE_LAYOUT.credit, bottom: 1.4 },
  contentWidth: WIDE_LAYOUT.contentWidth - WIDE_LAYOUT.panel.width - PANEL_GAP,
};

/** The lone species' card in landscape and square, in the bottom right corner. */
const LONE_CARD_WIDTH = { wide: 26, square: 32 };
/** The lone species' card along the bottom in portrait: the top species' column of the full panel. */
const LONE_BOTTOM_WIDTH = TALL_LAYOUT.panel.width / 2;
/** A photo's width for its height on the lone species' card, as most photos are. */
const LONE_PHOTO_ASPECT = 4 / 3;

/** Whether the lone species' card stands in the bottom right corner (landscape and square) rather than along the bottom. */
const isLoneInCorner = (caption: Pick<ShareCaption, 'isLoneSpecies'>, size: ImageSize) =>
  Boolean(caption.isLoneSpecies) && size.width >= size.height;

/** The lone species' card: in landscape and square as tall as its photo and names need, in portrait the panel's height. */
function loneCardSize(size: ImageSize, layout: ShareLayout): ImageSize {
  if (size.width < size.height) return { width: LONE_BOTTOM_WIDTH, height: BOTTOM_PANEL_HEIGHT };
  const width = size.width > size.height ? LONE_CARD_WIDTH.wide : LONE_CARD_WIDTH.square;
  const { pad, lead } = layout.panel;
  return { width, height: (width - pad * 2) / LONE_PHOTO_ASPECT + lead.textHeight + pad * 2 };
}

/** The layout for an image of `size`, at its own scale. */
function baseLayout(size: ImageSize, hasSpecies: boolean): ShareLayout {
  if (size.width <= size.height) return TALL_LAYOUT;
  return hasSpecies ? WIDE_SPECIES_LAYOUT : WIDE_LAYOUT;
}

/** How many fewer units span the image when each is `scale` times as large. */
const lostWidth = (scale: number) => 100 - 100 / scale;

/**
 * The species panel in units `scale` times as large: along the bottom it spans the image; at the side its rows
 * can't grow, and it keeps its medium width when smaller.
 */
function scaledPanel(panel: SpeciesPanelLayout, scale: number): SpeciesPanelLayout {
  if (panel.isAlongBottom) return { ...panel, width: panel.width - lostWidth(scale) };
  // Rows any larger would run into each other, so their text stays its medium size.
  const shrink = Math.max(1, scale);
  const { name, records, credit } = panel.row;
  const row = { name: name / shrink, records: records / shrink, credit: credit / shrink };
  return { ...panel, width: panel.width / Math.min(1, scale), row };
}

/** The layout for an image of `size`, in units `scale` times as large, so the widths that span the image hold fewer. */
function layoutFor(size: ImageSize, hasSpecies: boolean, scale: number): ShareLayout {
  const layout = baseLayout(size, hasSpecies);
  const contentWidth = layout.contentWidth - lostWidth(scale);
  return { ...layout, contentWidth, panel: scaledPanel(layout.panel, scale) };
}

/**
 * How much of the image, from its top left, the species panel leaves showing across and down.
 * @param content What the panel holds, which sets its height along the bottom; the top species by default.
 */
export function shownBesideSpecies(
  shape: ShareShape,
  uiScale: ShareUiScale,
  content: BottomPanelContent = {},
): { across: number; down: number } {
  const { width, height } = SHARE_SHAPES[shape];
  if (isLoneInCorner(content, { width, height })) return { across: 1, down: 1 };
  const scale = SHARE_UI_SCALES[uiScale];
  const { inset, panel } = layoutFor({ width, height }, true, scale);
  if (!panel.isAlongBottom) return { across: 1 - ((inset + panel.width) * scale) / 100, down: 1 };
  return { across: 1, down: 1 - ((inset + bottomPanelHeight(content)) * scale * width) / (100 * height) };
}

/** The least space to leave for the map's subject, above which the legend is kept clear of it too. */
const MIN_CLEAR_HEIGHT = 25;

/**
 * What the title card, the legend and the species panel cover at each edge of the image, in hundredths of its width.
 * @param isLoneSpecies Whether the panel holds one species alone, which in the corner covers the foot alone.
 */
export function coveredByCaption(shape: ShareShape, uiScale: ShareUiScale, hasSpecies: boolean, isLoneSpecies = false) {
  const size = SHARE_SHAPES[shape];
  const scale = SHARE_UI_SCALES[uiScale];
  if (hasSpecies && isLoneInCorner({ isLoneSpecies }, size)) return coveredByLoneCorner(size, scale);
  const { inset, bottomInset, card, legendHeight, panel } = layoutFor(size, hasSpecies, scale);
  const top = (inset + card.meta.baseline + card.pad) * scale;
  const hasBottomPanel = hasSpecies && panel.isAlongBottom;
  const panelTop = hasBottomPanel ? bottomInset + BOTTOM_PANEL_HEIGHT : 0;
  const legendTop = (hasBottomPanel ? panelTop + PANEL_GAP : bottomInset) + legendHeight;
  const hasRoomForLegend = (100 * size.height) / size.width - top - legendTop * scale >= MIN_CLEAR_HEIGHT;
  return {
    top,
    right: hasSpecies && !panel.isAlongBottom ? (inset + panel.width) * scale : 0,
    bottom: (hasRoomForLegend ? legendTop : panelTop) * scale,
    left: 0,
  };
}

/** What the title card and the lone species' card in the corner cover, as `coveredByCaption` gives it. */
function coveredByLoneCorner(size: ImageSize, scale: number) {
  const layout = layoutFor(size, false, scale);
  const top = (layout.inset + layout.card.meta.baseline + layout.card.pad) * scale;
  const cardTop = (layout.bottomInset + loneCardSize(size, layout).height) * scale;
  const hasRoomForCard = (100 * size.height) / size.width - top - cardTop >= MIN_CLEAR_HEIGHT;
  return { top, right: 0, bottom: hasRoomForCard ? cardTop : 0, left: 0 };
}

/** The space between the legend's card and the credits. */
const GAP = 1.5;
const DIVIDER_PAD = 1.2;
/** The outline round words written straight on the map. */
const HALO = 0.4;
const CREDIT_LINE_HEIGHT = 1.3;
const STEP_PAD = 1.6;
/** A capital with a flat top and foot, to measure the face's capital height by. */
const CAPITAL = 'H';
/** The month or year's size, as a share of the title's. */
const STEP_TEXT_SCALE = 0.75;
const SITE_CREDIT = 'GBIF.org';

/** The logo's bounds, in its own units. */
const [LOGO_MIN_X, LOGO_MIN_Y, LOGO_VIEW_WIDTH, LOGO_VIEW_HEIGHT] = LOCKUP.viewBox.split(' ').map(Number) as [
  number,
  number,
  number,
  number,
];
/** How far above the middle of its bounds the mark and capitals centre, in the logo's own units (see `LOCKUP`). */
const LOGO_CENTRE_RISE = 5;

/** The month or year in the title's serif, a little smaller, on a surface pill `height` px tall, its top right at the origin. */
function drawStepLabel(drawing: Drawing, label: string, height: number) {
  const { context, theme, unit, layout } = drawing;
  context.font = font(theme.serif, layout.card.title.size * STEP_TEXT_SCALE * unit, '600');
  const width = context.measureText(label).width + STEP_PAD * 2 * unit;
  context.translate(-width, 0);
  drawSurface(drawing, width, height);
  // Centred on the capitals, which every month and year starts with, so the words hold still from frame to frame
  // (centring each on its own ink would lift July's for its descender); the font's 'middle' sits low for capitals.
  const capHeight = context.measureText(CAPITAL).actualBoundingBoxAscent ?? 0;
  context.fillStyle = theme.text;
  context.fillText(label, STEP_PAD * unit, (height + capHeight) / 2);
}

/** The logo, its mark and capitals centred on `middle` px from the top. */
function drawLogo({ context, theme, unit, layout }: Drawing, middle: number) {
  const scale = (layout.logoWidth * unit) / LOGO_VIEW_WIDTH;
  context.save();
  context.translate(layout.card.pad * unit, middle);
  context.scale(scale, scale);
  context.translate(-LOGO_MIN_X, LOGO_CENTRE_RISE - LOGO_MIN_Y - LOGO_VIEW_HEIGHT / 2);
  context.fillStyle = theme.leaf;
  context.fill(new Path2D(LOCKUP.leaf));
  context.strokeStyle = theme.accent;
  context.lineWidth = LOCKUP.coilStrokeWidth;
  context.lineCap = 'round';
  context.lineJoin = 'round';
  context.stroke(new Path2D(LOCKUP.coil));
  context.fillStyle = theme.accent;
  context.fill(new Path2D(LOCKUP.ball));
  context.fillStyle = theme.text;
  context.fill(new Path2D(LOCKUP.letters));
  context.restore();
}

/** A run of text in one font, cut to fit, and its width. */
interface TextRun {
  text: string;
  font: string;
  width: number;
}

/** Text cut short to fit `maxWidth`, measured in its font. */
function textRun(context: Context, text: string, textFont: string, maxWidth: number): TextRun {
  context.font = textFont;
  const fitted = fitText(context, text, maxWidth);
  return { text: fitted, font: textFont, width: context.measureText(fitted).width };
}

/** The line under the title: the scientific name in italic, then what the map shows; empty when there is neither. */
function metaRuns({ context, caption, theme, unit, layout }: Drawing, maxWidth: number): TextRun[] {
  const size = layout.card.meta.size * unit;
  const runs: TextRun[] = [];
  if (caption.scientificName) {
    runs.push(textRun(context, caption.scientificName, font(theme.serif, size * 1.1, 'italic'), maxWidth));
  }
  if (!caption.subtitle) return runs;
  const nameWidth = runs[0]?.width ?? 0;
  const subtitle = caption.scientificName ? ` · ${caption.subtitle}` : caption.subtitle;
  runs.push(textRun(context, subtitle, font(theme.sans, size), maxWidth - nameWidth));
  return runs;
}

/** The logo in the title card, `cardHeight` px tall, and the hairline between it and the title. */
function drawHeaderLogo(drawing: Drawing, cardHeight: number) {
  const { context, theme, unit, layout } = drawing;
  const { pad, textLeft } = layout.card;
  drawLogo(drawing, cardHeight / 2);
  context.fillStyle = theme.border;
  const top = DIVIDER_PAD * unit;
  context.fillRect((textLeft - pad) * unit, top, Math.max(1, HAIRLINE * unit), cardHeight - top * 2);
}

/**
 * The card with the logo alone, as tall as a title-only card, its top left at the origin.
 * @returns The card's size, in px.
 */
function drawLogoCard(drawing: Drawing): ImageSize {
  const { unit, layout } = drawing;
  const { pad, textLeft, title } = layout.card;
  const size = { width: (textLeft - pad) * unit, height: (title.baseline + pad) * unit };
  drawSurface(drawing, size.width, size.height);
  drawLogo(drawing, size.height / 2);
  return size;
}

/** The title card's size, and its title's text size in the layout's units, which a long title shrinks. */
type TitleCard = ImageSize & { titleSize: number };

/** The least a long title shrinks to, as a share of its size, before it is cut short instead. */
const MIN_TITLE_SCALE = 0.6;

/** The title's text size, in the layout's units: smaller for a long title, down to a floor, so more of it fits. */
function fittedTitleSize({ context, caption, theme, unit, layout }: Drawing, maxWidth: number): number {
  return fittedSize(context, caption.title, maxWidth, {
    size: layout.card.title.size,
    minScale: MIN_TITLE_SCALE,
    fontAt: (size) => font(theme.serif, size * unit, caption.italicTitle ? 'italic 600' : '600'),
  });
}

/** How far below where the logo centres its letters stand, in its own units: the T's foot is at y 175.6, 37.6 below. */
const LOGO_BASELINE_DROP = 37.6;

/** Where the logo's letters stand, in px from the top, when it is centred on `middle`. */
function logoBaseline({ unit, layout }: Drawing, middle: number): number {
  return middle + (LOGO_BASELINE_DROP * layout.logoWidth * unit) / LOGO_VIEW_WIDTH;
}

/**
 * The card with the logo, the title and the details under it, as wide as they need, its top left at the origin.
 * @returns The card's size, in px, and its title's text size.
 */
function drawTitleCard(drawing: Drawing): TitleCard {
  const { context, caption, theme, unit, layout } = drawing;
  const { pad, textLeft, title, meta } = layout.card;
  const maxWidth = (layout.contentWidth - textLeft - pad) * unit;
  const titleSize = fittedTitleSize(drawing, maxWidth);
  const titleFont = font(theme.serif, titleSize * unit, caption.italicTitle ? 'italic 600' : '600');
  const titleRun = textRun(context, caption.title, titleFont, maxWidth);
  const details = metaRuns(drawing, maxWidth);
  const detailsWidth = details.reduce((total, run) => total + run.width, 0);
  const height = ((details.length ? meta : title).baseline + pad) * unit;
  const width = Math.max(titleRun.width, detailsWidth) + (textLeft + pad) * unit;
  drawSurface(drawing, width, height);
  drawHeaderLogo(drawing, height);

  context.fillStyle = theme.text;
  context.font = titleRun.font;
  // A title alone stands on the logo's line, whatever size it shrinks to; over details it keeps its own.
  const baseline = details.length ? title.baseline * unit : logoBaseline(drawing, height / 2);
  context.fillText(titleRun.text, textLeft * unit, baseline);
  context.fillStyle = theme.muted;
  let cursor = textLeft * unit;
  for (const run of details) {
    context.font = run.font;
    context.fillText(run.text, cursor, meta.baseline * unit);
    cursor += run.width;
  }
  return { width, height, titleSize };
}

/** The width of the legend's own card, in hundredths of the image's. */
const legendCardWidth = ({ legend, card }: ShareLayout) => legend.width + card.pad * 2;

/** The credits' lines, wrapped to the space beside the legend's card unless they go below it; sets their font. */
function creditLines(drawing: Drawing, size: ImageSize): string[] {
  const { context, caption, theme, unit, layout } = drawing;
  const credit = [SITE_CREDIT, caption.credit].filter(Boolean).join(' · ');
  context.font = font(theme.sans, layout.credit.size * unit);
  const isBelow = layout.credit.bottom < layout.bottomInset;
  const legendWidth = caption.legend && !isBelow ? legendCardWidth(layout) + GAP : 0;
  const loneWidth = loneCornerWidth(drawing, size);
  return wrapText(context, credit, size.width - (layout.inset * 2 + legendWidth + loneWidth) * unit);
}

/** The width the lone species' card and the gap before it take in the corner; 0 when it isn't there. */
function loneCornerWidth({ caption, layout }: Drawing, size: ImageSize): number {
  return isLoneInCorner(caption, size) ? loneCardSize(size, layout).width + GAP : 0;
}

/** The credits, outlined on the map, right-aligned to its origin: below the legend's card, or beside it and clear of it. */
function drawCredit(drawing: Drawing, size: ImageSize) {
  const { context, theme, unit, layout } = drawing;
  const lines = creditLines(drawing, size);
  context.textAlign = 'right';
  context.lineJoin = 'round';
  context.lineWidth = HALO * unit;
  context.strokeStyle = theme.bg;
  context.fillStyle = theme.text;
  lines.forEach((line, index) => {
    const baseline = (index - lines.length + 1) * layout.credit.size * CREDIT_LINE_HEIGHT * unit;
    context.strokeText(line, 0, baseline);
    context.fillText(line, 0, baseline);
  });
  context.textAlign = 'left';
}

/** The labels under the legend's colour bar, which runs from `left` px. */
function drawLegendLabels({ context, theme, unit, layout }: Drawing, legend: ShareLegend, left: number) {
  const { top, width: barWidth, textSize, labelTop } = layout.legend;
  const width = barWidth * unit;
  context.fillStyle = theme.subtle;
  context.font = font(theme.sans, textSize * unit);
  const textTop = (top + labelTop) * unit;
  if (legend.hasEndLabels) {
    drawEndLabels(context, legend.labels, left, width, textTop);
    return;
  }
  // Every other boundary's label, spread evenly from edge to edge as the page's legend does.
  const shown = legend.labels.filter((_label, index) => index % 2 === 0);
  const widths = shown.map((label) => context.measureText(label).width);
  const totalWidth = widths.reduce((sum, labelWidth) => sum + labelWidth, 0);
  const gap = shown.length > 1 ? (width - totalWidth) / (shown.length - 1) : 0;
  let offset = 0;
  shown.forEach((label, index) => {
    context.fillText(label, left + offset, textTop);
    offset += widths[index]! + gap;
  });
}

/** Words at the bar's two ends, the last ending at its right edge. */
function drawEndLabels(
  context: CanvasRenderingContext2D,
  labels: readonly string[],
  left: number,
  width: number,
  textTop: number,
) {
  labels.forEach((label, index) => {
    const offset = Math.min(index * width, width - context.measureText(label).width);
    context.fillText(label, left + offset, textTop);
  });
}

/** The least a long legend title shrinks to, as a share of its size, before it is cut short instead. */
const MIN_LEGEND_TITLE_SCALE = 0.8;

/** The legend's title, its colour bar and the labels under it, up to `right` px. */
function drawLegend(drawing: Drawing, legend: ShareLegend, right: number) {
  const { context, theme, unit, layout } = drawing;
  const { top, textSize, swatchTop, swatchHeight } = layout.legend;
  const width = layout.legend.width * unit;
  const left = right - width;
  const fontAt = (size: number) => font(theme.sans, size * unit, '500');
  context.fillStyle = theme.muted;
  context.font = fontAt(
    fittedSize(context, legend.title, width, { size: textSize, minScale: MIN_LEGEND_TITLE_SCALE, fontAt }),
  );
  context.fillText(fitText(context, legend.title, width), left, (top + textSize) * unit);
  let swatchLeft = left;
  legend.colours.forEach((colour, index) => {
    const swatchWidth = width * (legend.widths?.[index] ?? 1 / legend.colours.length);
    context.fillStyle = colour;
    context.fillRect(swatchLeft, (top + swatchTop) * unit, swatchWidth, swatchHeight * unit);
    swatchLeft += swatchWidth;
  });
  drawLegendLabels(drawing, legend, left);
}

/** The font size the caption's faces are loaded at; any size loads the whole variable font. */
const FONT_PROBE_PX = 16;

/** Loads the caption's faces, so a canvas draws them rather than a fallback. */
export function loadShareFonts(theme: ShareTheme): Promise<unknown> {
  const faces = [`600 ${FONT_PROBE_PX}px ${theme.serif}`, `italic ${FONT_PROBE_PX}px ${theme.serif}`];
  faces.push(`${FONT_PROBE_PX}px ${theme.sans}`, `500 ${FONT_PROBE_PX}px ${theme.sans}`);
  return Promise.all(faces.map((face) => document.fonts.load(face)));
}

/** The legend: on a frame of Spread's first records, its year's cells, as the map's legend dock shows them. */
function frameLegend({ caption, theme }: Drawing): ShareLegend | null {
  const { timeline, stepLabel, legend } = caption;
  if (!legend || !timeline?.isStacked || !stepLabel) return legend;
  return cellsLegend(timeline, stepLabel, theme);
}

/** The legend's card at the image's bottom left, and the credits at its bottom right, above a panel along the bottom. */
function drawFoot(drawing: Drawing, size: ImageSize) {
  const { context, caption, unit, layout } = drawing;
  const hasBottomPanel = hasPanel(caption) && layout.panel.isAlongBottom && !isLoneInCorner(caption, size);
  const bottom = size.height - (hasBottomPanel ? bottomPanelHeight(caption) + PANEL_GAP : 0) * unit;
  const legend = frameLegend(drawing);
  if (legend) {
    const width = legendCardWidth(layout);
    context.save();
    context.translate(layout.inset * unit, bottom - (layout.bottomInset + layout.legendHeight) * unit);
    drawSurface(drawing, width * unit, layout.legendHeight * unit);
    drawLegend(drawing, legend, (width - layout.card.pad) * unit);
    context.restore();
  }
  context.save();
  // Clear of the lone species' card in the corner.
  const creditsRight = size.width - (layout.inset + loneCornerWidth(drawing, size)) * unit;
  context.translate(creditsRight, bottom - layout.credit.bottom * unit);
  drawCredit(drawing, size);
  context.restore();
}

/** How far down the image the credits' first line starts, in px. */
function creditsTop(drawing: Drawing, size: ImageSize): number {
  const { unit, layout } = drawing;
  const lineCount = creditLines(drawing, size).length;
  const creditsHeight = ((lineCount - 1) * CREDIT_LINE_HEIGHT + 1) * layout.credit.size;
  return size.height - (layout.credit.bottom + creditsHeight) * unit;
}

/**
 * A record's panel down the side ends under its details, so the legend and the credits keep their places level with
 * each other, as with no panel, and the panel stops above the credits.
 */
function recordLayout(layout: ShareLayout): ShareLayout {
  if (layout.panel.isAlongBottom) return layout;
  return { ...layout, bottomInset: WIDE_LAYOUT.bottomInset, credit: WIDE_LAYOUT.credit };
}

/** Whether the caption has a panel beside the map, of species or a record. */
const hasPanel = (caption: ShareCaption) => Boolean(caption.species ?? panelSubject(caption));

/** What says how tall the panel along the bottom is. */
export type BottomPanelContent = Pick<ShareCaption, 'featured' | 'record' | 'isLoneSpecies'>;

/** The panel's height along the bottom: Analyse's species takes a shorter tray, and a record as much as its details need. */
function bottomPanelHeight({ featured, record }: BottomPanelContent): number {
  if (featured) return TRAY_HEIGHT;
  return record ? recordTrayHeight(TALL_LAYOUT.panel, record.details.length) : BOTTOM_PANEL_HEIGHT;
}

/** How wide the timeline's bars are in Analyse's tray, and the share of each bar's slot left as a gap. */
const BAR_GAP = 0.25;

/** Skeleton bars' heights, as shares of the chart's, repeated along it: a chart's shape with no data in it. */
const SKELETON_HEIGHTS = [0.45, 0.6, 0.8, 0.65, 0.5, 0.7];

/** `count` still skeleton bars in `box` while the timeline's are counted, as the panel's skeleton blocks are drawn. */
function drawSkeletonBars({ context, theme }: Drawing, count: number, box: Box) {
  const slot = box.width / count;
  context.fillStyle = theme.border;
  for (let index = 0; index < count; index++) {
    const height = SKELETON_HEIGHTS[index % SKELETON_HEIGHTS.length]! * box.height;
    context.fillRect(box.left + index * slot, box.top + box.height - height, slot * (1 - BAR_GAP), height);
  }
}

/** Says in the middle of `box` that the part of the map shown has nothing to chart, in place of empty bars. */
function drawNoRecords({ context, theme, layout, unit }: Drawing, isStacked: boolean, box: Box) {
  context.fillStyle = theme.subtle;
  context.font = font(theme.sans, layout.panel.row.records * unit);
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillText(
    isStacked ? 'No cells in view' : 'No records in view',
    box.left + box.width / 2,
    box.top + box.height / 2,
  );
  context.textAlign = 'left';
  context.textBaseline = 'alphabetic';
}

/** The bars of a GIF's timeline in `box`, to scale with the tallest, the frame's own in the accent. */
function drawTimeline(drawing: Drawing, timeline: ShareTimelineBars, box: Box) {
  const { context, theme } = drawing;
  const { bars, current, isStacked } = timeline;
  if (!timeline.isLoading && bars.every((bar) => !bar.value)) {
    drawNoRecords(drawing, isStacked, box);
    return;
  }
  // Not a floor of 1: a share of the group's records is a fraction, and would scale to nothing.
  const tallest = Math.max(Number.MIN_VALUE, ...bars.map((bar) => bar.value));
  const slot = box.width / bars.length;
  const labelSize = drawing.layout.panel.row.credit * drawing.unit;
  const foot = box.top + box.height - labelSize * 1.5;
  const heightOf = (value: number) => (value / tallest) * (foot - box.top);
  drawBarLabels(drawing, bars, { ...box, top: box.top + box.height, height: labelSize });
  if (timeline.isLoading) {
    drawSkeletonBars(drawing, bars.length, { ...box, height: foot - box.top });
    return;
  }
  bars.forEach((bar, index) => {
    const left = box.left + index * slot;
    const width = slot * (1 - BAR_GAP);
    if (index === current || !isStacked) {
      context.fillStyle = index === current ? theme.accent : theme.bar;
      context.fillRect(left, foot - heightOf(bar.value), width, heightOf(bar.value));
      return;
    }
    // Spread by first record: the year's new cells on those recorded before, as on its chart.
    context.fillStyle = theme.barBefore;
    context.fillRect(left, foot - heightOf(bar.value - bar.fresh), width, heightOf(bar.value - bar.fresh));
    context.fillStyle = theme.barNew;
    context.fillRect(left, foot - heightOf(bar.value), width, heightOf(bar.fresh));
  });
}

/** Each bar's label, centred under it, along the foot of `box` (`box.top` is the baseline). */
function drawBarLabels({ context, theme }: Drawing, bars: readonly TimelineBar[], box: Box) {
  const slot = box.width / bars.length;
  context.fillStyle = theme.subtle;
  context.font = font(theme.sans, box.height);
  context.textAlign = 'center';
  bars.forEach((bar, index) => {
    if (bar.label) context.fillText(bar.label, box.left + (index + 0.5 - BAR_GAP / 2) * slot, box.top);
  });
  context.textAlign = 'left';
}

/**
 * Analyse's species, `height` px tall, its top left at the origin: a tray along the bottom with the timeline's bars
 * beside the names, or down the side with them under the years.
 */
function drawFeatured(drawing: Drawing, featured: ShareRecord, height: number) {
  const timeline = drawing.caption.timeline?.bars.length ? drawing.caption.timeline : undefined;
  const aside = drawing.layout.panel.isAlongBottom
    ? drawSpeciesTray(drawing, featured, height, Boolean(timeline))
    : drawRecordPanel(drawing, featured, height, Boolean(timeline));
  if (timeline && aside) drawTimeline(drawing, timeline, aside);
}

/** Draws the panel, `height` px tall, its top left at the origin. */
function drawPanel(drawing: Drawing, height: number) {
  const { caption } = drawing;
  if (caption.featured) drawFeatured(drawing, caption.featured, height);
  else if (panelSubject(caption)) drawRecordPanel(drawing, panelSubject(caption)!, height);
  else drawSpeciesPanel(drawing, caption.species!, height);
}

/** Where the panel goes, in px: down the right side, or along the bottom; a record's down the side ends above the credits. */
function panelPlace(drawing: Drawing, size: ImageSize): Pick<Box, 'left' | 'top' | 'height'> {
  const { caption, unit, layout } = drawing;
  const inset = layout.inset * unit;
  const isRecordBeside = caption.record && !layout.panel.isAlongBottom;
  const foot = isRecordBeside ? creditsTop(drawing, size) - GAP * unit : size.height - layout.bottomInset * unit;
  const height = layout.panel.isAlongBottom ? bottomPanelHeight(caption) * unit : foot - inset;
  return { left: size.width - inset - layout.panel.width * unit, top: foot - height, height };
}

/** The lone species' card at the image's foot: in the bottom right corner in landscape and square, at the left in portrait. */
function drawLoneCard(drawing: Drawing, species: readonly PanelSpecies[], size: ImageSize) {
  const { context, caption, unit, layout } = drawing;
  const card = loneCardSize(size, layout);
  const left = isLoneInCorner(caption, size) ? size.width / unit - layout.inset - card.width : layout.inset;
  context.save();
  context.translate(left * unit, size.height - (layout.bottomInset + card.height) * unit);
  drawLoneSpecies(drawing, species, card.width * unit, card.height * unit);
  context.restore();
}

/** Where the title was drawn, in hundredths of the image's width, so the preview can lay a field over it. */
export interface TitleCardBox {
  /** Where the card's part that holds the title starts. */
  top: number;
  left: number;
  /** The space kept clear at the image's right. */
  right: number;
  width: number;
  height: number;
  pad: number;
  textSize: number;
}

/** Where the title is in a title card of `card` px, on an image `imageWidth` px wide. */
function titleBox({ layout, unit }: Drawing, card: TitleCard, imageWidth: number): TitleCardBox {
  const { inset, contentWidth, card: text } = layout;
  const titleLeft = text.textLeft - text.pad;
  const scale = (unit * 100) / imageWidth;
  return {
    top: inset * scale,
    left: (inset + titleLeft) * scale,
    right: 100 - (inset + contentWidth) * scale,
    width: (card.width / unit - titleLeft) * scale,
    height: (card.height / unit) * scale,
    pad: text.pad * scale,
    textSize: card.titleSize * scale,
  };
}

/** Where the preview lays its controls over the drawn caption, in hundredths of the image's width. */
export interface CaptionBoxes {
  /** The title, for a field over it; null when the card holds the logo alone. */
  title: TitleCardBox | null;
  /** The record's photo, to drag its crop; null without one. */
  recordPhoto: Box | null;
}

/** Draws what floats over the map in an image of `size` (the share card's preview too). */
export function drawCaption(context: Context, caption: ShareCaption, theme: ShareTheme, size: ImageSize): CaptionBoxes {
  const scale = SHARE_UI_SCALES[caption.uiScale ?? 'medium'];
  const unit = (size.width / 100) * scale;
  // In the corner, the lone species' card leaves the title and credits where they are with no panel.
  const panelLayout = layoutFor(size, hasPanel(caption) && !isLoneInCorner(caption, size), scale);
  const layout = caption.record ? recordLayout(panelLayout) : panelLayout;
  const drawing: Drawing = { context, caption, theme, unit, layout };
  const inset = layout.inset * unit;
  context.save();
  context.translate(inset, inset);
  const titleCard = panelSubject(caption) || caption.isRecordLoading ? null : drawTitleCard(drawing);
  const card = titleCard ?? drawLogoCard(drawing);
  if (caption.stepLabel) {
    // Level with the logo, at the right of the space the species panel leaves.
    context.translate(layout.contentWidth * unit, 0);
    drawStepLabel(drawing, caption.stepLabel, card.height);
  }
  context.restore();

  drawFoot(drawing, size);

  const title = titleCard && titleBox(drawing, titleCard, size.width);
  if (caption.isLoneSpecies && caption.species) drawLoneCard(drawing, caption.species, size);
  if (!hasPanel(caption) || caption.isLoneSpecies) return { title, recordPhoto: null };
  const place = panelPlace(drawing, size);
  context.save();
  context.translate(place.left, place.top);
  drawPanel(drawing, place.height);
  context.restore();
  const photo = caption.record?.photo && drawing.leadPhoto;
  if (!photo) return { title, recordPhoto: null };
  const toShare = (px: number) => (px * 100) / size.width;
  return {
    title,
    recordPhoto: {
      left: toShare(place.left + photo.left),
      top: toShare(place.top + photo.top),
      width: toShare(photo.width),
      height: toShare(photo.height),
    },
  };
}

/**
 * Draws the share image onto a canvas of `size`.
 * @param map The map, rendered at `size`.
 */
export function drawShareImage(
  context: Context,
  map: CanvasImageSource,
  caption: ShareCaption,
  theme: ShareTheme,
  size: ImageSize,
): void {
  context.fillStyle = theme.bg;
  context.fillRect(0, 0, size.width, size.height);
  context.drawImage(map, 0, 0, size.width, size.height);
  drawCaption(context, caption, theme, size);
}
