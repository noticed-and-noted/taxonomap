/**
 * The card a player shares, drawn on a canvas: the photo with its credit, the beast's names and figures, and the lines
 * saying where it comes from. Sizes are in hundredths of the card's width.
 */
import { compact, MONTH_NAMES } from '~/lib/format';
import { fittedSize, fitText, font, HAIRLINE, type Brush } from '~/lib/share/canvas';
import { drawMark } from '~/lib/share/header';
import { drawPhoto, type Box } from '~/lib/share/speciesPanel';
import type { SharePhoto } from '~/lib/share/topSpecies';
import type { BeastSpecies } from './species';

/** 4:5, the tallest a feed shows whole. */
export const CARD_SIZE = { width: 1080, height: 1350 } as const;

const FULL_WIDTH = 100;
const EDGE = 3;
const PADDING = 7;
const INNER_WIDTH = FULL_WIDTH - PADDING * 2;
const FRAME_RADIUS = 2;

const TOP_LINE = { baseline: 11.6, size: 3.8, markTop: 7.2, markHeight: 6, gap: 2 };
const PHOTO = { top: 15.5, height: 57 };
const CREDIT = { baseline: 75.6, size: 2 };
const NAME = { baseline: 85.5, size: 8 };
const SCIENTIFIC_NAME = { baseline: 90.8, size: 3.6 };
const FIGURES = { ruleTop: 94, labelBaseline: 98.2, valueBaseline: 103.2, labelSize: 2.2, valueSize: 3.8 };
const LINES = { ruleTop: 106, firstBaseline: 110.4, secondBaseline: 114, size: 2.6 };
const FOOT = { baseline: 119.6, size: 2.6 };

const MIN_TEXT_SCALE = 0.55;
const FIGURE_COUNT = 3;

export interface CardContent {
  species: BeastSpecies;
  photo: SharePhoto | null;
  /** Where the beast comes from, a line each (`cardLines`). */
  lines: readonly [string, string];
  /** Where to play, without its protocol: "app.taxonomap.com/beast". */
  address: string;
}

interface TextStyle {
  size: number;
  baseline: number;
  colour: string;
  /** The face at a size in px. */
  face: (px: number) => string;
  left?: number;
  width?: number;
  align?: 'left' | 'right';
}

/** Writes one line, shrunk to fit its width and cut short past that. */
function writeLine({ context, unit }: Brush, text: string, style: TextStyle) {
  const { size, baseline, colour, face, left = PADDING, width = INNER_WIDTH, align = 'left' } = style;
  const maxWidth = width * unit;
  const fontAt = (textSize: number) => face(textSize * unit);
  context.font = fontAt(fittedSize(context, text, maxWidth, { size, minScale: MIN_TEXT_SCALE, fontAt }));
  context.fillStyle = colour;
  context.textAlign = align;
  context.fillText(fitText(context, text, maxWidth), (align === 'right' ? left + width : left) * unit, baseline * unit);
  context.textAlign = 'left';
}

/** The page's ground and the card's frame. */
function drawFrame({ context, theme, unit }: Brush) {
  context.fillStyle = theme.bg;
  context.fillRect(0, 0, CARD_SIZE.width, CARD_SIZE.height);
  context.beginPath();
  context.roundRect(
    EDGE * unit,
    EDGE * unit,
    CARD_SIZE.width - EDGE * 2 * unit,
    CARD_SIZE.height - EDGE * 2 * unit,
    FRAME_RADIUS * unit,
  );
  context.fillStyle = theme.surface;
  context.fill();
  context.strokeStyle = theme.border;
  context.lineWidth = HAIRLINE * 2 * unit;
  context.stroke();
}

/** The game's name beside the fern, and what kind of animal it is at the right. */
function drawTopLine(brush: Brush, { kind }: BeastSpecies) {
  const { theme, unit } = brush;
  const { baseline, size, markTop, markHeight, gap } = TOP_LINE;
  const markWidth = drawMark(brush, PADDING * unit, markTop * unit, markHeight * unit) / unit;
  const left = PADDING + markWidth + gap;
  const half = INNER_WIDTH / 2;
  const line = { size, baseline };
  const serif = (px: number) => font(theme.serif, px, '600');
  writeLine(brush, 'Birthday Beast', { ...line, colour: theme.text, face: serif, left, width: half });
  const sans = (px: number) => font(theme.sans, px);
  const right = { left: PADDING + half, width: half, align: 'right' as const };
  writeLine(brush, kind, { ...line, size: size * 0.8, colour: theme.muted, face: sans, ...right });
}

/** The photo's credit as its licence asks: who took it, the licence, and that it has been cropped. */
export function photoCredit({ creator, licence }: Pick<SharePhoto, 'creator' | 'licence'>): string {
  const owner = creator && !creator.startsWith('©') ? `© ${creator}` : creator;
  return ['Photo', [owner, licence, 'cropped'].filter(Boolean).join(' · ')].join(' ');
}

/** A rule across the card. */
function drawRule({ context, theme, unit }: Brush, top: number) {
  context.fillStyle = theme.border;
  context.fillRect(PADDING * unit, top * unit, INNER_WIDTH * unit, HAIRLINE * unit);
}

/** Rarity, records and best month, side by side. */
function drawFigures(brush: Brush, { rarity, records, peakMonth }: BeastSpecies) {
  const { theme } = brush;
  const figures = [
    ['Rarity', rarity],
    ['Records on GBIF', compact(records)],
    ['Peak month', MONTH_NAMES[peakMonth - 1]!],
  ] as const;
  const width = INNER_WIDTH / FIGURE_COUNT;
  drawRule(brush, FIGURES.ruleTop);
  figures.forEach(([label, value], index) => {
    const column = { left: PADDING + index * width, width: width - 2 };
    const sans = (px: number) => font(theme.sans, px);
    const strong = (px: number) => font(theme.sans, px, '500');
    const { labelSize, labelBaseline, valueSize, valueBaseline } = FIGURES;
    writeLine(brush, label, { ...column, size: labelSize, baseline: labelBaseline, colour: theme.subtle, face: sans });
    writeLine(brush, value, { ...column, size: valueSize, baseline: valueBaseline, colour: theme.text, face: strong });
  });
}

/** The beast's names, the scientific one under a common one. */
function drawNames(brush: Brush, { name, scientificName, isScientific }: BeastSpecies) {
  const { theme } = brush;
  const nameFace = (px: number) => font(theme.serif, px, isScientific ? 'italic 600' : '600');
  writeLine(brush, name, { ...NAME, colour: theme.text, face: nameFace });
  if (isScientific) return;
  const italic = (px: number) => font(theme.serif, px, 'italic');
  writeLine(brush, scientificName, { ...SCIENTIFIC_NAME, colour: theme.muted, face: italic });
}

/** Where the beast comes from, then where to play and whose data it is. */
function drawFoot(brush: Brush, { lines, address }: CardContent) {
  const { theme } = brush;
  const sans = (px: number) => font(theme.sans, px);
  const [first, second] = lines;
  drawRule(brush, LINES.ruleTop);
  writeLine(brush, first, { size: LINES.size, baseline: LINES.firstBaseline, colour: theme.text, face: sans });
  writeLine(brush, second, { size: LINES.size, baseline: LINES.secondBaseline, colour: theme.muted, face: sans });
  const strong = (px: number) => font(theme.sans, px, '500');
  const wide = INNER_WIDTH * 0.75;
  writeLine(brush, `What’s yours? ${address}`, { ...FOOT, colour: theme.accent, face: strong, width: wide });
  const right = { left: PADDING + wide, width: INNER_WIDTH - wide, align: 'right' as const };
  writeLine(brush, 'Data: GBIF.org', { ...FOOT, size: 2, colour: theme.subtle, face: sans, ...right });
}

/** Draws the whole card on a canvas of `CARD_SIZE`. */
export function drawBeastCard(brushes: Omit<Brush, 'unit'>, content: CardContent): void {
  const brush: Brush = { ...brushes, unit: CARD_SIZE.width / FULL_WIDTH };
  const { unit, theme } = brush;
  const { species, photo } = content;
  const photoBox: Box = {
    left: PADDING * unit,
    top: PHOTO.top * unit,
    width: INNER_WIDTH * unit,
    height: PHOTO.height * unit,
  };
  drawFrame(brush);
  drawTopLine(brush, species);
  drawPhoto(brush, { name: species.name, isScientific: species.isScientific, photo }, photoBox);
  const sans = (px: number) => font(theme.sans, px);
  if (photo) writeLine(brush, photoCredit(photo), { ...CREDIT, colour: theme.subtle, face: sans });
  drawNames(brush, species);
  drawFigures(brush, species);
  drawFoot(brush, content);
}
