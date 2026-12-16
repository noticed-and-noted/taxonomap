/**
 * Draws the image the share card saves: the map, rendered flat at the image's size, framed by solid bands in the page
 * colour. The header band holds the fern mark, the title and a GIF frame's step; the foot band (down the right side
 * in landscape) holds what the view adds: the timeline's bars, the area's top species or a record's photo and details. The
 * legend sits on the map at its bottom left and the credits at its bottom right. Sizes are in hundredths of the
 * image's width, so a shape reads alike at any size. Text is sized for a phone's feed, where an image is about 390 px
 * wide; landscape, with less height to spare, is tighter.
 */
import type { Theme } from '~/lib/basemaps';
import { readThemeStyle } from '~/lib/theme';
import { cellsLegend } from './cellsLegend';
import {
  CARD_GAP,
  fitText,
  fittedSize,
  font,
  HAIRLINE,
  MAP_RADIUS,
  setFittedFont,
  type Context,
  type Drawing,
} from './canvas';
import { drawHeader, headerContentWidth, loneSpecies } from './header';
import type { ShareRecord } from './record';
import {
  creditText,
  detailRows,
  drawInsetCredit,
  drawPhoto,
  drawRecordDetails,
  drawTopSpecies,
  LOADING_DETAILS,
  type Box,
  type PanelSpecies,
} from './speciesPanel';
import { drawFloatingPhoto, drawTimelineBars, floatingPhotoWidth } from './timelineBars';

/** The shapes on offer: landscape fits link previews, square and portrait fit social feeds. */
export const SHARE_SHAPES = {
  landscape: { width: 1200, height: 675 },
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

/** The sides a custom size may have, in pixels: no smaller than a phone's feed, no larger than canvases allow. */
export const CUSTOM_SIDE = { min: 320, max: 4000 } as const;

export const DEFAULT_CUSTOM_SIZE: ImageSize = { width: 1600, height: 840 };

/** A typed side kept to the custom range, in whole pixels; anything unreadable is `fallback`. */
export function clampCustomSide(side: number, fallback: number): number {
  if (!Number.isFinite(side)) return fallback;
  return Math.round(Math.min(CUSTOM_SIDE.max, Math.max(CUSTOM_SIDE.min, side)));
}

/**
 * A custom size with one side typed, the other following at the same ratio when they are linked.
 * @param current The size before the edit, whose ratio a linked edit keeps.
 */
export function resizedCustom(current: ImageSize, typed: Partial<ImageSize>, isLinked: boolean): ImageSize {
  const ratio = current.height / current.width;
  const width = clampCustomSide(typed.width ?? current.width, current.width);
  const height = clampCustomSide(typed.height ?? current.height, current.height);
  if (!isLinked) return { width, height };
  if (typed.width !== undefined) return { width, height: clampCustomSide(width * ratio, height) };
  return { width: clampCustomSide(height / ratio, width), height };
}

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
  /** The month or year a GIF frame shows, written large in the serif at the header's right. */
  stepLabel?: string | undefined;
  /** The step's value in words, under its name ("0.4% of bird records"). */
  stepValue?: string | undefined;
  /** Analyse's species: its names and years in the header in place of the title, its photo beside the timeline. */
  featured?: ShareRecord | undefined;
  /** A GIF frame's timeline, as bars along the foot. */
  timeline?: ShareTimelineBars | undefined;
  legend: ShareLegend | null;
  /** The area's top species, most-recorded first, for the foot (nulls while they load); none leaves the foot out. */
  species?: readonly PanelSpecies[] | undefined;
  /** The record open in Explore's list: its names lead the header, its photo and details fill the foot. */
  record?: ShareRecord | undefined;
  /** A record is still loading: the header holds the mark alone already, so the map's title doesn't flash up. */
  isRecordLoading?: boolean | undefined;
  /** The filter picks one species, so its photo leads the header and there is no foot. */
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

/** What the foot shows: the top species, or a record. */
export type SharePanel = Pick<ShareCaption, 'species' | 'record' | 'isLoneSpecies'>;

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

/**
 * The size an image is made at: a still at its shape's own size or a multiple, a GIF smaller so it can be sent.
 * @param resolution A named resolution, or a custom size, which a GIF keeps too and which sets the shape itself.
 */
export function imageSize(shape: ShareShape, resolution: ShareResolution | ImageSize, isGif: boolean): ImageSize {
  if (typeof resolution === 'object') return resolution;
  const size = SHARE_SHAPES[shape];
  const { stillScale, gifLongSide } = SHARE_RESOLUTIONS[resolution];
  return scaledSize(size, isGif ? gifLongSide : Math.max(size.width, size.height) * stillScale);
}

/** Where everything sits, in hundredths of the image's width (at the medium scale). */
export interface ShareLayout {
  /** Wider than tall: the foot's content stands down the right side instead, beside the map. */
  isWide: boolean;
  /** The space between the image's edges and what is drawn in the bands. */
  inset: number;
  /** The header band: its height, the photo's side, the title's and details' text sizes and the mark's height. */
  header: { height: number; photo: number; title: number; meta: number; mark: number };
  /** The credits' text size. */
  credits: { size: number };
  legend: { width: number; textSize: number; swatchHeight: number };
  /** The foot's spacing and text sizes: the step's name and value, species rows and details. */
  foot: {
    pad: number;
    gap: number;
    step: number;
    value: number;
    name: number;
    records: number;
    credit: number;
    detailRow: number;
  };
  /** How tall the foot is along the bottom: for the timeline, and for the species side by side. */
  timelineHeight: number;
  speciesHeight: number;
  /** A listed species' row height along the bottom, in portrait. */
  /** How wide the foot's content is down the right side, in landscape. */
  asideWidth: number;
}

const WIDE_LAYOUT: ShareLayout = {
  isWide: true,
  inset: 2.5,
  header: { height: 9.5, photo: 6, title: 2.1, meta: 1.7, mark: 4.6 },
  credits: { size: 1.3 },
  legend: { width: 19, textSize: 1.2, swatchHeight: 1 },
  foot: { pad: 1.6, gap: 1.2, step: 3.2, value: 1.5, name: 1.5, records: 1.25, credit: 1.1, detailRow: 3.6 },
  timelineHeight: 0,
  speciesHeight: 0,
  asideWidth: 30,
};
/** Square and portrait. */
const TALL_LAYOUT: ShareLayout = {
  isWide: false,
  inset: 3,
  header: { height: 12, photo: 7.5, title: 2.8, meta: 2.1, mark: 5.8 },
  credits: { size: 1.6 },
  legend: { width: 28, textSize: 1.7, swatchHeight: 1.3 },
  foot: { pad: 2, gap: 1.6, step: 4.4, value: 1.9, name: 1.9, records: 1.6, credit: 1.4, detailRow: 4.6 },
  timelineHeight: 12,
  speciesHeight: 25,
  asideWidth: 0,
};

/** How much taller than wide an image is before its species are listed rather than set side by side: portrait's. */
const PORTRAIT_RATIO = 1.2;
/** A record's details stand stacked in one column, beside its photo along the bottom or under it down the side. */
const DETAIL_COLUMNS = 1;

const layoutOf = (size: ImageSize) => (size.width > size.height ? WIDE_LAYOUT : TALL_LAYOUT);

/** Whether the image is portrait, tall enough that its timeline can take more height. */
const isPortrait = (size: ImageSize) => size.height >= size.width * PORTRAIT_RATIO;

/** What the foot holds: Analyse's timeline, the area's top species or a record's details. */
type FootKind = 'timeline' | 'species' | 'record';

/** What says what the foot holds and how tall it is. */
export type BottomPanelContent = Pick<ShareCaption, 'featured' | 'record' | 'isLoneSpecies' | 'isRecordLoading'> &
  Partial<Pick<ShareCaption, 'species'>>;

/**
 * What the foot holds, if anything; the lone species goes in the header, so it has none.
 * @param isSpeciesAssumed Whether a caption with neither a subject nor its species yet counts as having them.
 */
function footKind(content: BottomPanelContent, isSpeciesAssumed: boolean): FootKind | null {
  if (content.featured) return 'timeline';
  if (content.record || content.isRecordLoading) return 'record';
  if (content.isLoneSpecies) return null;
  return content.species || isSpeciesAssumed ? 'species' : null;
}

/** The bands' sizes, in the layout's units: the header, the foot along the bottom and the side column. */
interface Bands {
  header: number;
  foot: number;
  aside: number;
}

/**
 * How tall a record's foot is along the bottom: its details' rows, at least as tall as its photo, padded.
 * @param record The record; none while it loads, when the foot holds a skeleton of every detail and a photo.
 */
function recordFootHeight(layout: ShareLayout, record: ShareRecord | undefined): number {
  const isLoading = !record;
  const detailCount = isLoading ? LOADING_DETAILS.length : record.details.length;
  const hasPhoto = isLoading || Boolean(record.photo);
  const detailsHeight = detailRows(detailCount, DETAIL_COLUMNS) * layout.foot.detailRow;
  const photoHeight = hasPhoto ? RECORD_PHOTO_MIN_SIDE : 0;
  // The card stands CARD_GAP off the image's bottom edge, so the band holds that too.
  return Math.max(detailsHeight, photoHeight) + layout.foot.pad * 2 + CARD_GAP;
}

/**
 * How tall the foot is along the bottom for what it holds, in the layout's units.
 * @param record The record whose photo and details a record's foot holds.
 */
function footHeight(layout: ShareLayout, size: ImageSize, kind: FootKind, record: ShareRecord | undefined): number {
  if (kind === 'timeline')
    return isPortrait(size) ? layout.timelineHeight * PORTRAIT_TIMELINE_SCALE : layout.timelineHeight;
  if (kind === 'record') return recordFootHeight(layout, record);
  return layout.speciesHeight;
}

/** How much taller portrait's timeline is than square's, as it has the height to spare. */
const PORTRAIT_TIMELINE_SCALE = 1.25;

/** The bands of an image of `size` whose foot holds `kind`. */
function bandsOf(size: ImageSize, kind: FootKind | null, record?: ShareRecord): Bands {
  const layout = layoutOf(size);
  const hasFootBand = Boolean(kind) && !layout.isWide;
  return {
    header: layout.header.height,
    foot: hasFootBand ? footHeight(layout, size, kind!, record) : 0,
    aside: kind && kind !== 'timeline' && layout.isWide ? layout.asideWidth : 0,
  };
}

/**
 * How much of the image, from its top left, the foot and the side column leave showing across and down.
 * @param frame The image's size, or any size of its proportions.
 * @param content What the foot holds, which sets its height; the top species by default.
 */
export function shownBesideSpecies(
  frame: ImageSize,
  uiScale: ShareUiScale,
  content: BottomPanelContent = {},
): { across: number; down: number } {
  const scale = SHARE_UI_SCALES[uiScale];
  const bands = bandsOf(frame, footKind(content, true), content.record);
  const down = 1 - (bands.foot * scale * frame.width) / (100 * frame.height);
  return { across: 1 - (bands.aside * scale) / 100, down };
}

/** The least space to leave for the map's subject, above which the legend is kept clear of it too. */
const MIN_CLEAR_HEIGHT = 25;

/** The legend's height on the map, in the layout's units: its title, its colour bar and the labels under it. */
const legendHeight = ({ legend }: ShareLayout) => legend.textSize * 2.6 + legend.swatchHeight;

/**
 * What the bands and the legend cover at each edge of the image, in hundredths of its width.
 * @param hasSpecies Whether the foot holds the area's top species.
 * @param isLoneSpecies Whether the filter picks one species, which goes in the header, leaving no foot.
 */
export function coveredByCaption(size: ImageSize, uiScale: ShareUiScale, hasSpecies: boolean, isLoneSpecies = false) {
  const scale = SHARE_UI_SCALES[uiScale];
  const layout = layoutOf(size);
  const bands = bandsOf(size, hasSpecies && !isLoneSpecies ? 'species' : null);
  const top = bands.header * scale;
  const foot = bands.foot * scale;
  const withLegend = foot + (legendHeight(layout) + layout.inset) * scale;
  const hasRoomForLegend = (100 * size.height) / size.width - top - withLegend >= MIN_CLEAR_HEIGHT;
  return { top, right: bands.aside * scale, bottom: hasRoomForLegend ? withLegend : foot, left: 0 };
}

/** The image's parts, in px: the bands, the side column and the map they leave. */
interface Frame {
  /** The header's card. */
  header: Box;
  map: Box;
  /** The foot's content box, along the bottom or down the side; null when there is none. */
  foot: Box | null;
  /** The bands' cards: the header's, and the foot's or the side column's. */
  cards: Box[];
}

/**
 * Where the bands and the map go on an image of `size`. Each band is a card set off the image's edges, the map
 * showing round it; the map's box is the space between them.
 */
function frameOf(drawing: Drawing, bands: Bands, size: ImageSize): Frame {
  const { unit, layout } = drawing;
  const { width, height } = size;
  const pad = layout.foot.pad * unit;
  const gap = CARD_GAP * unit;
  const fullHeader = { left: gap, top: gap, width: width - gap * 2, height: bands.header * unit - gap };
  // The header shrinks to its words, but landscape's Analyse holds its timeline at its right end.
  // Along the bottom, Analyse's species' photo stands beside the header, which leaves it room.
  const photoRoom = drawing.caption.featured ? floatingPhotoWidth(drawing) + gap : 0;
  const header =
    drawing.caption.featured && layout.isWide
      ? fullHeader
      : { ...fullHeader, width: headerContentWidth(drawing, fullHeader.width - photoRoom) };
  const footTop = height - bands.foot * unit;
  const asideLeft = width - bands.aside * unit;
  const map = { left: 0, top: bands.header * unit, width: asideLeft, height: footTop - bands.header * unit };
  if (bands.aside) {
    // Down the side the column runs the image's height, and the header shrinks to its words beside it.
    const aside = { left: asideLeft, top: gap, width: bands.aside * unit - gap, height: height - gap * 2 };
    const fitted = { ...header, width: headerContentWidth(drawing, asideLeft - gap * 2) };
    // The column's content sits inside its card, padded alike on every side.
    const foot = {
      left: aside.left + pad,
      top: aside.top + pad,
      width: aside.width - pad * 2,
      height: aside.height - pad * 2,
    };
    return { header: fitted, map, foot, cards: [fitted, aside] };
  }
  if (!bands.foot) return { header, map, foot: null, cards: [header] };
  const footCard = { left: gap, top: footTop, width: width - gap * 2, height: bands.foot * unit - gap };
  // Its content sits inside its card, padded alike on every side, as the side column's.
  const foot = {
    left: footCard.left + pad,
    top: footCard.top + pad,
    width: footCard.width - pad * 2,
    height: footCard.height - pad * 2,
  };
  return { header, map, foot, cards: [header, footCard] };
}

/** How opaque the cards' fill is. */
const CARD_OPACITY = 0.95;

/** The bands' cards in the page colour over the map, rounded all round, each with a hairline border. */
function paintBands({ context, theme, unit }: Drawing, frame: Frame) {
  context.beginPath();
  for (const card of frame.cards) context.roundRect(card.left, card.top, card.width, card.height, MAP_RADIUS * unit);
  context.fillStyle = theme.bg;
  // Slightly see-through, as the map's legend dock is; what the cards hold is drawn after, solid.
  context.globalAlpha = CARD_OPACITY;
  context.fill();
  context.globalAlpha = 1;
  context.strokeStyle = theme.border;
  context.lineWidth = HAIRLINE * unit;
  context.stroke();
}

/** The outline round words written straight on the map, in the layout's units. */
const HALO = 0.4;

/** Writes `text` from `left` at `baseline` with an outline in the page colour, so it reads over the map. */
function haloText({ context, theme, unit }: Drawing, text: string, left: number, baseline: number) {
  context.save();
  context.lineJoin = 'round';
  context.lineWidth = HALO * unit;
  context.strokeStyle = theme.bg;
  context.strokeText(text, left, baseline);
  context.restore();
  context.fillText(text, left, baseline);
}

/** The labels under the legend's colour bar, from `left` px, their baseline at `baseline`. */
function drawLegendLabels(drawing: Drawing, legend: ShareLegend, left: number, baseline: number) {
  const { context, theme, unit, layout } = drawing;
  const width = layout.legend.width * unit;
  context.fillStyle = theme.subtle;
  context.font = font(theme.sans, layout.legend.textSize * unit);
  if (legend.hasEndLabels) {
    legend.labels.forEach((label, index) => {
      const offset = Math.min(index * width, width - context.measureText(label).width);
      haloText(drawing, label, left + offset, baseline);
    });
    return;
  }
  // Every other boundary's label, spread evenly from edge to edge as the page's legend does.
  const shown = legend.labels.filter((_label, index) => index % 2 === 0);
  const widths = shown.map((label) => context.measureText(label).width);
  const totalWidth = widths.reduce((sum, labelWidth) => sum + labelWidth, 0);
  const gap = shown.length > 1 ? (width - totalWidth) / (shown.length - 1) : 0;
  let offset = 0;
  shown.forEach((label, index) => {
    haloText(drawing, label, left + offset, baseline);
    offset += widths[index]! + gap;
  });
}

/** The least a long legend title shrinks to, as a share of its size, before it is cut short instead. */
const MIN_LEGEND_TITLE_SCALE = 0.8;

/** The legend on the map, its top left at `left`, `top` px: its title, its colour bar and the labels under it. */
function drawLegend(drawing: Drawing, legend: ShareLegend, left: number, top: number) {
  const { context, theme, unit, layout } = drawing;
  const { textSize, swatchHeight } = layout.legend;
  const width = layout.legend.width * unit;
  const fontAt = (size: number) => font(theme.sans, size * unit, '500');
  context.fillStyle = theme.muted;
  context.font = fontAt(
    fittedSize(context, legend.title, width, { size: textSize, minScale: MIN_LEGEND_TITLE_SCALE, fontAt }),
  );
  haloText(drawing, fitText(context, legend.title, width), left, top + textSize * unit);
  const swatchTop = top + textSize * 1.5 * unit;
  let swatchLeft = left;
  legend.colours.forEach((colour, index) => {
    const swatchWidth = width * (legend.widths?.[index] ?? 1 / legend.colours.length);
    context.fillStyle = colour;
    context.fillRect(swatchLeft, swatchTop, swatchWidth, swatchHeight * unit);
    swatchLeft += swatchWidth;
  });
  drawLegendLabels(drawing, legend, left, swatchTop + (swatchHeight + textSize * 1.1) * unit);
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

const SITE_CREDIT = 'GBIF.org';
/** The space between the photo's credit and the data's, in the layout's units. */
const CREDITS_GAP = 2;

/**
 * The credits on the map at its bottom right, outlined as the legend is: GBIF's and the basemap's, and before them
 * the header photo's, where there is room beside the legend.
 */
function drawCredits(drawing: Drawing, map: Box, legendWidth: number) {
  const { context, caption, theme, unit, layout } = drawing;
  const inset = layout.inset * unit;
  const right = map.left + map.width - inset;
  const baseline = map.top + map.height - inset;
  const room = map.width - inset * 2 - legendWidth;
  const fullCredit = [SITE_CREDIT, caption.credit].filter(Boolean).join(' · ');
  const fontAt = (size: number) => font(theme.sans, size * unit);
  setFittedFont(context, fullCredit, room, { size: layout.credits.size, fontAt });
  context.fillStyle = theme.subtle;
  context.textAlign = 'right';
  const dataCredit = fitText(context, fullCredit, room);
  haloText(drawing, dataCredit, right, baseline);
  // Analyse's species' and a record's photos carry their credit inset; only the lone species' joins the map's.
  const subject = loneSpecies(drawing);
  const photoRight = right - context.measureText(dataCredit).width - CREDITS_GAP * unit;
  const photoRoom = photoRight - (right - room);
  if (subject?.photo && photoRoom > 0) {
    haloText(drawing, creditText(drawing, subject, photoRoom, layout.credits.size), photoRight, baseline);
  }
  context.textAlign = 'left';
}

/** The least side of a record's photo in the foot, in the layout's units, so a record with few details still shows it. */
const RECORD_PHOTO_MIN_SIDE = 12;
/** A record's photo down the side column: as wide as the column, 4:3. */
const RECORD_PHOTO_ASPECT = 4 / 3;

/**
 * A record's photo in the foot's `box`: square at its left along the bottom, across its top down the side.
 * @param record The record; null while it loads, for a blank placeholder.
 * @returns Where the photo went, and the box left beside or under it for the details.
 */
function drawRecordPhoto(drawing: Drawing, record: ShareRecord | null, box: Box): { photo: Box; rest: Box } {
  const gap = drawing.layout.foot.gap * 2 * drawing.unit;
  if (drawing.layout.isWide) {
    const photo = { ...box, height: box.width / RECORD_PHOTO_ASPECT };
    drawPhoto(drawing, record, photo);
    const top = photo.top + photo.height + gap;
    return { photo, rest: { ...box, top, height: box.top + box.height - top } };
  }
  const photo = { ...box, width: box.height };
  drawPhoto(drawing, record, photo);
  const left = photo.left + photo.width + gap;
  return { photo, rest: { ...box, left, width: box.left + box.width - left } };
}

/**
 * A record's foot in `box`: its photo with its credit inset, if any, then its details; while it loads, a skeleton.
 * @returns Where the photo went, to drag its crop; null without one.
 */
function drawRecordFoot(drawing: Drawing, record: ShareRecord | undefined, box: Box): Box | null {
  if (!record) {
    const { rest } = drawRecordPhoto(drawing, null, box);
    drawRecordDetails(drawing, LOADING_DETAILS, rest, DETAIL_COLUMNS);
    return null;
  }
  if (!record.photo) {
    drawRecordDetails(drawing, record.details, box, DETAIL_COLUMNS);
    return null;
  }
  const { photo, rest } = drawRecordPhoto(drawing, record, box);
  drawInsetCredit(drawing, record, drawing.layout.foot.credit, photo);
  drawRecordDetails(drawing, record.details, rest, DETAIL_COLUMNS);
  return photo;
}

/**
 * The foot's content in `box`: the timeline's bars, the area's top species, or a record's photo and details.
 * @returns Where a record's photo went; null otherwise.
 */
function drawFoot(drawing: Drawing, kind: FootKind, box: Box): Box | null {
  const { caption } = drawing;
  if (kind === 'record') return drawRecordFoot(drawing, caption.record, box);
  if (kind === 'timeline') drawTimelineBars(drawing, caption.timeline, box);
  else drawTopSpecies(drawing, caption.species!, box);
  return null;
}

/** How wide landscape's timeline is in the header, in the layout's units. */
const HEADER_TIMELINE_WIDTH = 26;

/**
 * Landscape's timeline: its bars at the header's right.
 * @returns The header's box left beside the bars, for the mark, the title and the step.
 */
function drawHeaderTimeline(drawing: Drawing, frame: Frame): Box {
  const { unit, layout } = drawing;
  const inset = layout.inset * unit;
  const width = HEADER_TIMELINE_WIDTH * unit;
  const { header } = frame;
  const left = header.left + header.width - inset - width;
  const pad = inset / 2;
  const box = { left, top: header.top + pad, width, height: header.height - pad * 2 };
  drawTimelineBars(drawing, drawing.caption.timeline, box);
  return { ...header, width: left - header.left };
}

/**
 * Analyse's header, with its species' photo floating on the map: at the image's top right beside the header, or in
 * landscape at the left below it, the header holding the bars at its right there.
 */
function timelineHeader(drawing: Drawing, frame: Frame): Box {
  const gap = CARD_GAP * drawing.unit;
  const { map, header } = frame;
  if (drawing.layout.isWide) {
    drawFloatingPhoto(drawing, { left: map.left + gap, top: map.top + gap });
    return drawHeaderTimeline(drawing, frame);
  }
  drawFloatingPhoto(drawing, { left: map.left + map.width - gap - floatingPhotoWidth(drawing), top: header.top });
  return header;
}

/** Where the title was drawn, in hundredths of the image's width, so the preview can lay a field over it. */
export interface TitleCardBox {
  top: number;
  left: number;
  /** The space kept clear at the image's right, for the mark. */
  right: number;
  width: number;
  height: number;
  pad: number;
  textSize: number;
}

/** Where the preview lays its controls over the drawn caption, in hundredths of the image's width. */
export interface CaptionBoxes {
  /** The title, for a field over it; null when the header names Analyse's species or a record. */
  title: TitleCardBox | null;
  /** The record's photo, to drag its crop; null without one. */
  recordPhoto: Box | null;
}

/** A box in px as hundredths of an image `imageWidth` px wide. */
function inHundredths<Shape extends object>(box: Shape, imageWidth: number): Shape {
  const entries = Object.entries(box).map(([key, px]) => [key, ((px as number) * 100) / imageWidth]);
  return Object.fromEntries(entries) as Shape;
}

/** Draws the bands and what they hold over the map in an image of `size` (the share card's preview too). */
export function drawCaption(context: Context, caption: ShareCaption, theme: ShareTheme, size: ImageSize): CaptionBoxes {
  const unit = (size.width / 100) * SHARE_UI_SCALES[caption.uiScale ?? 'medium'];
  const layout = layoutOf(size);
  const drawing: Drawing = { context, caption, theme, unit, layout };
  const kind = footKind(caption, false);
  const frame = frameOf(drawing, bandsOf(size, kind, caption.record), size);
  paintBands(drawing, frame);
  const legend = frameLegend(drawing);
  const inset = layout.inset * unit;
  if (legend)
    drawLegend(drawing, legend, inset, frame.map.top + frame.map.height - inset - legendHeight(layout) * unit);
  const header = drawHeader(drawing, kind === 'timeline' ? timelineHeader(drawing, frame) : frame.header, size.width);
  const footPhoto = kind && frame.foot ? drawFoot(drawing, kind, frame.foot) : null;
  drawCredits(drawing, frame.map, legend ? (layout.legend.width + CREDITS_GAP) * unit : 0);
  const recordPhoto = footPhoto && inHundredths(footPhoto, size.width);
  return { title: header.title && inHundredths(header.title, size.width), recordPhoto };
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
