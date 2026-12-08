/**
 * The share image's header band: the fern mark at the left, the lone species' photo, the title in the
 * serif over its details, and on a GIF frame the month or year at the right.
 */
import { BALL, COIL, COIL_STROKE_WIDTH, LEAF, MARK_VIEWBOX } from '~/lib/wordmark';
import { fitText, fittedSize, font, type Context, type Drawing } from './canvas';
import type { ShareRecord } from './record';
import { drawPhoto, type Box, type PanelSubject } from './speciesPanel';

/** The mark's bounds, in its own units. */
const [MARK_MIN_X, MARK_MIN_Y, MARK_VIEW_WIDTH, MARK_VIEW_HEIGHT] = MARK_VIEWBOX.split(' ').map(Number) as [
  number,
  number,
  number,
  number,
];

/** The least a long title shrinks to, as a share of its size, before it is cut short instead. */
const MIN_TITLE_SCALE = 0.6;
/** The space between a run of details, in the layout's units of the details' size. */
const DETAILS_LINE_GAP = 0.8;
/** How far the title field the preview lays over the title reaches past its words. */
const TITLE_FIELD_PAD = 0.6;
/** A capital's height in the faces used, as a share of their size, to centre the lines on the band. */
const CAP_HEIGHT = 0.72;

/** What the header says: its title, set in italic when it is a scientific name, and the details under it. */
interface HeaderWords {
  title: string;
  isItalic: boolean;
  scientificName?: string | undefined;
  details: string;
}

/** What the header drew, in px: the title, for a field the preview lays over it. */
export interface HeaderBoxes {
  title: (Box & { pad: number; textSize: number; right: number }) | null;
}

/** The subject whose photo the image shows and credits, if any; null while the lone species loads. */
export function photoSubject({ caption }: Drawing): PanelSubject | null | undefined {
  if (caption.featured) return caption.featured;
  if (caption.record) return caption.record;
  if (caption.isLoneSpecies) return caption.species?.[0];
  return undefined;
}

/** A record's or Analyse's species' details on one line, without their labels. */
const detailValues = ({ details }: ShareRecord) => details.map((detail) => detail.value).join(' · ');

/** The header's words: the subject's own names for Analyse's species and a record, else the caption's title. */
function headerWords({ caption }: Drawing): HeaderWords {
  const subject = caption.featured ?? caption.record;
  if (!subject) {
    return {
      title: caption.title,
      isItalic: Boolean(caption.italicTitle),
      scientificName: caption.scientificName,
      details: caption.subtitle,
    };
  }
  // A record's details go in the foot; Analyse's species' (its years) stay with its names.
  const details = caption.featured ? detailValues(caption.featured) : '';
  return { title: subject.name, isItalic: subject.isScientific, scientificName: subject.scientificName, details };
}

/** The fern mark, `height` px tall, its top left at `left` px across and `top` px down; returns its width. */
function drawMark({ context, theme }: Drawing, left: number, top: number, height: number): number {
  const scale = height / MARK_VIEW_HEIGHT;
  context.save();
  context.translate(left, top);
  context.scale(scale, scale);
  context.translate(-MARK_MIN_X, -MARK_MIN_Y);
  context.fillStyle = theme.leaf;
  context.fill(new Path2D(LEAF));
  context.strokeStyle = theme.accent;
  context.lineWidth = COIL_STROKE_WIDTH;
  context.lineCap = 'round';
  context.stroke(new Path2D(COIL));
  context.fillStyle = theme.accent;
  context.fill(new Path2D(BALL));
  context.restore();
  return MARK_VIEW_WIDTH * scale;
}

/** The details line: the scientific name in italic, then the details, cut to `maxWidth`, from `left` at `baseline`. */
function drawDetails(drawing: Drawing, words: HeaderWords, maxWidth: number, at: { left: number; baseline: number }) {
  const { context, theme, unit, layout } = drawing;
  const size = layout.header.meta * unit;
  context.fillStyle = theme.muted;
  let cursor = at.left;
  if (words.scientificName) {
    const italic = font(theme.serif, size * 1.1, 'italic');
    cursor += writeRun(context, words.scientificName, italic, { left: cursor, baseline: at.baseline, maxWidth });
  }
  if (!words.details) return;
  const details = words.scientificName ? ` · ${words.details}` : words.details;
  writeRun(context, details, font(theme.sans, size), {
    left: cursor,
    baseline: at.baseline,
    maxWidth: at.left + maxWidth - cursor,
  });
}

/** Writes `text` in `textFont`, cut to `maxWidth`, and returns its width. */
function writeRun(
  context: Context,
  text: string,
  textFont: string,
  at: { left: number; baseline: number; maxWidth: number },
) {
  context.font = textFont;
  const fitted = fitText(context, text, at.maxWidth);
  context.fillText(fitted, at.left, at.baseline);
  return context.measureText(fitted).width;
}

/** The title's size, in the layout's units: smaller for a long title, down to a floor, so more of it fits. */
function titleSize({ context, theme, unit, layout }: Drawing, words: HeaderWords, maxWidth: number): number {
  return fittedSize(context, words.title, maxWidth, {
    size: layout.header.title,
    minScale: MIN_TITLE_SCALE,
    fontAt: (size) => titleFont(theme, size * unit, words.isItalic),
  });
}

/** The title's face at `px`. */
const titleFont = (theme: Drawing['theme'], px: number, isItalic: boolean) =>
  font(theme.serif, px, isItalic ? 'italic 600' : '600');

/** How far below the title's baseline the details' stands, in px. */
const detailsDrop = ({ unit, layout }: Drawing) => layout.header.meta * (DETAILS_LINE_GAP + CAP_HEIGHT) * unit;

/** The title's baseline, centring it, and the details under it if any, on `middle`, in px. */
function titleBaseline(drawing: Drawing, size: number, hasDetails: boolean, middle: number): number {
  const capHeight = size * CAP_HEIGHT * drawing.unit;
  if (!hasDetails) return middle + capHeight / 2;
  return middle - (detailsDrop(drawing) - capHeight) / 2;
}

/** Where the header's words go, in px: from `left` to `right`, centred on `middle`. */
interface TextSpan {
  left: number;
  right: number;
  middle: number;
}

/**
 * The title over its details, in the space `span` leaves.
 * @returns Where the title is, for a field over it.
 */
function drawWords(drawing: Drawing, words: HeaderWords, span: TextSpan): NonNullable<HeaderBoxes['title']> {
  const { context, theme, unit } = drawing;
  const maxWidth = span.right - span.left;
  const size = titleSize(drawing, words, maxWidth);
  const hasDetails = Boolean(words.scientificName || words.details);
  const baseline = titleBaseline(drawing, size, hasDetails, span.middle);
  context.fillStyle = theme.text;
  const titleWidth = writeRun(context, words.title, titleFont(theme, size * unit, words.isItalic), {
    left: span.left,
    baseline,
    maxWidth,
  });
  if (hasDetails) drawDetails(drawing, words, maxWidth, { left: span.left, baseline: baseline + detailsDrop(drawing) });
  const pad = TITLE_FIELD_PAD * unit;
  const textSize = size * unit;
  return {
    left: span.left - pad,
    top: baseline - textSize * 1.05,
    width: titleWidth + pad * 2,
    height: textSize * 1.4,
    pad,
    textSize,
    right: 0,
  };
}

/** Whether the header leads with a photo: only the lone species', as a record's stands in the foot. */
const hasHeaderPhoto = ({ caption }: Drawing) => Boolean(caption.isLoneSpecies && !caption.featured && !caption.record);

/** The lone species' photo, from `left`, centred on `middle`; null for any other header. */
function drawHeaderPhoto(drawing: Drawing, left: number, middle: number): Box | null {
  if (!hasHeaderPhoto(drawing)) return null;
  const subject = photoSubject(drawing) ?? null;
  const side = drawing.layout.header.photo * drawing.unit;
  const photo = { left, top: middle - side / 2, width: side, height: side };
  drawPhoto(drawing, subject, photo);
  return photo;
}

/** How far below the step's name its value stands, in its own sizes. */
const STEP_VALUE_DROP = 1.8;

/**
 * A GIF frame's step at the band's right: its name in the serif over its value in words, centred on `middle`.
 * @returns How wide they are, in px; 0 for a still.
 */
export function drawStepWords(drawing: Drawing, right: number, middle: number): number {
  const { context, caption, theme, unit, layout } = drawing;
  if (!caption.stepLabel) return 0;
  const { step, value } = layout.foot;
  const valueDrop = value * STEP_VALUE_DROP * unit;
  const baseline = middle - (valueDrop - step * CAP_HEIGHT * unit) / 2;
  context.textAlign = 'right';
  context.fillStyle = theme.text;
  context.font = font(theme.serif, step * unit, '600');
  const labelWidth = context.measureText(caption.stepLabel).width;
  context.fillText(caption.stepLabel, right, baseline);
  context.fillStyle = theme.muted;
  context.font = font(theme.sans, value * unit);
  const stepValue = caption.stepValue ?? '';
  context.fillText(stepValue, right, baseline + valueDrop);
  context.textAlign = 'left';
  return Math.max(labelWidth, context.measureText(stepValue).width);
}

/**
 * The header band in `box`: the fern mark at the left, then the lone species' photo, the title and its details; on a
 * GIF frame, its step at the right.
 * @returns Where the title was drawn, only when it is the caption's own, which the viewer edits.
 */
export function drawHeader(drawing: Drawing, box: Box, imageWidth: number): HeaderBoxes {
  const { caption, unit, layout } = drawing;
  const inset = layout.inset * unit;
  const middle = box.top + box.height / 2;
  const markHeight = layout.header.mark * unit;
  const markWidth = drawMark(drawing, box.left + inset, middle - markHeight / 2, markHeight);
  const photo = drawHeaderPhoto(drawing, box.left + inset + markWidth + inset, middle);
  if (caption.isRecordLoading) return { title: null };

  const textRight = box.left + box.width - inset;
  // Along the bottom the timeline's foot writes the step; in landscape it stands here, before the bars.
  const stepWidth = drawing.layout.isWide ? drawStepWords(drawing, textRight, middle) : 0;
  const left = (photo ? photo.left + photo.width : box.left + inset + markWidth) + inset * 0.8;
  const right = textRight - (stepWidth ? stepWidth + inset : 0);
  const title = drawWords(drawing, headerWords(drawing), { left, right, middle });
  // Analyse's species and a record are named for what they are; only the caption's own title is the viewer's to edit.
  if (caption.featured || caption.record) return { title: null };
  return { title: { ...title, right: imageWidth - right } };
}

/** The details line's width in px: the scientific name in italic, then the details. */
function detailsWidth({ context, theme, unit, layout }: Drawing, words: HeaderWords): number {
  const size = layout.header.meta * unit;
  let width = 0;
  if (words.scientificName) {
    context.font = font(theme.serif, size * 1.1, 'italic');
    width += context.measureText(words.scientificName).width;
  }
  if (!words.details) return width;
  context.font = font(theme.sans, size);
  return width + context.measureText(words.scientificName ? ` · ${words.details}` : words.details).width;
}

/**
 * How wide the header's content is, in px, up to `maxWidth`: the mark, the lone species' photo, and
 * the title or its details, whichever is wider, inset at either end. A card fitted to it holds it all.
 */
export function headerContentWidth(drawing: Drawing, maxWidth: number): number {
  const { context, theme, unit, layout } = drawing;
  const inset = layout.inset * unit;
  const markWidth = (MARK_VIEW_WIDTH * layout.header.mark) / MARK_VIEW_HEIGHT;
  const lead =
    inset + (markWidth + (hasHeaderPhoto(drawing) ? layout.header.photo + layout.inset : 0)) * unit + inset * 0.8;
  const words = headerWords(drawing);
  const size = titleSize(drawing, words, maxWidth - lead - inset);
  context.font = titleFont(theme, size * unit, words.isItalic);
  const wordsWidth = Math.max(context.measureText(words.title).width, detailsWidth(drawing, words));
  // Rounded up, so the sums drawHeader makes again from the card never fall a hair short and cut the words.
  return Math.min(maxWidth, Math.ceil(lead + wordsWidth + inset));
}
