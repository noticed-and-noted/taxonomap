/**
 * What the share image's foot holds beside the map: the area's most-recorded species, or a record's details;
 * and the photos, names and credits the header draws too. Along the foot of a square image the species stand side by
 * side; in portrait, and down a landscape image's right side, they are listed one under another. Sizes are in
 * hundredths of the image's width, as the rest of the image's.
 */
import { compact, initials } from '~/lib/format';
import { fitText, fittedSize, font, HAIRLINE, setFittedFont, type Drawing } from './canvas';
import type { RecordDetail } from './record';
import { CENTRED_FOCUS, type PhotoFocus, type ShareSpecies } from './topSpecies';

const SPECIES_COUNT = 5;
const PHOTO_RADIUS = 0.8;

/** A species as the foot shows it: null while it loads, drawn as a skeleton. */
export type PanelSpecies = ShareSpecies | null;

/** What a photo and its name show: a species, a record or Analyse's species. */
export type PanelSubject = Pick<ShareSpecies, 'name' | 'isScientific' | 'photo'>;

/** The foot while its species load. */
export const LOADING_SPECIES: readonly PanelSpecies[] = Array<null>(SPECIES_COUNT).fill(null);

/** How much of a line's width its skeleton takes, for the name, the records and the credit. */
const SKELETON_WIDTHS = { name: 0.7, records: 0.4, credit: 0.55 };

/** A rectangle, in px. */
export interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** The photographer, with a © unless their name already carries one. */
const creatorText = (creator: string) => (creator.startsWith('©') ? creator : `© ${creator}`);

/**
 * The photographer and licence fitted to `maxWidth`, setting the context's font to `size` (in the layout's units) or
 * smaller: it shrinks first, then only a long name is cut short, never the licence.
 */
export function creditText(drawing: Drawing, { photo }: PanelSubject, maxWidth: number, size: number): string {
  const { context, theme, unit } = drawing;
  if (!photo) return '';
  const licence = photo.creator ? ` · ${photo.licence}` : photo.licence;
  const name = photo.creator ? creatorText(photo.creator) : '';
  setFittedFont(context, name + licence, maxWidth, { size, fontAt: (textSize) => font(theme.sans, textSize * unit) });
  if (!name) return licence;
  return fitText(context, name, maxWidth - context.measureText(licence).width) + licence;
}

/** How much of a photo scaled to cover a box hangs outside it, across and down, in the box's units. */
function spareCover(
  photo: Pick<HTMLImageElement, 'naturalWidth' | 'naturalHeight'>,
  box: Pick<Box, 'width' | 'height'>,
) {
  const scale = Math.max(box.width / photo.naturalWidth, box.height / photo.naturalHeight);
  return { spareWidth: photo.naturalWidth * scale - box.width, spareHeight: photo.naturalHeight * scale - box.height };
}

/** Clamps a focus to the photo's edges. */
const clampFocus = (value: number) => Math.min(1, Math.max(0, value));

/**
 * Where the crop of a photo covering a box sits once dragged: the photo follows the drag until its edge meets the box's.
 * @param drag How far the drag has gone, across and down, in the box's units.
 */
export function draggedFocus(
  start: PhotoFocus,
  photo: Pick<HTMLImageElement, 'naturalWidth' | 'naturalHeight'>,
  box: Pick<Box, 'width' | 'height'>,
  drag: { across: number; down: number },
): PhotoFocus {
  const { spareWidth, spareHeight } = spareCover(photo, box);
  return {
    across: spareWidth > 0 ? clampFocus(start.across - drag.across / spareWidth) : start.across,
    down: spareHeight > 0 ? clampFocus(start.down - drag.down / spareHeight) : start.down,
  };
}

/**
 * The photo, cropped to cover a rounded box at its focus; the name's initials when there is none, or a plain block
 * while loading.
 * @param radius Its corners, in the layout's units: one for all, or each from the top left, as `roundRect` takes them.
 */
export function drawPhoto(
  { context, theme, unit }: Drawing,
  subject: PanelSubject | null,
  box: Box,
  radius: number | readonly number[] = PHOTO_RADIUS,
) {
  const { left, top, width, height } = box;
  context.save();
  context.beginPath();
  const radii = typeof radius === 'number' ? radius * unit : radius.map((corner) => corner * unit);
  context.roundRect(left, top, width, height, radii);
  context.fillStyle = theme.border;
  context.fill();
  const photo = subject?.photo;
  if (photo) {
    context.clip();
    const { across, down } = photo.focus ?? CENTRED_FOCUS;
    const { spareWidth, spareHeight } = spareCover(photo.element, box);
    context.drawImage(
      photo.element,
      left - spareWidth * across,
      top - spareHeight * down,
      width + spareWidth,
      height + spareHeight,
    );
  } else if (subject) {
    context.fillStyle = theme.muted;
    context.font = font(theme.serif, Math.min(width, height) / 3, '600');
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText(initials(subject.name), left + width / 2, top + height / 2);
  }
  context.restore();
}

const CREDIT_PAD = 0.6;
/** How dark the photo is behind its inset credit, as on the app's own photos (`LicenceBadge`). */
const CREDIT_SHADE = 'rgb(0 0 0 / 0.6)';
const CREDIT_TEXT = '#fff';

/** The photo's credit, `size` units tall, on a shade inside the bottom left corner of `box`. */
export function drawInsetCredit(drawing: Drawing, subject: PanelSubject, size: number, box: Box) {
  const { context, unit } = drawing;
  const pad = CREDIT_PAD * unit;
  const credit = creditText(drawing, subject, box.width - pad * 4, size);
  if (!credit) return;
  const width = context.measureText(credit).width + pad * 2;
  const height = size * unit + pad * 2;
  // The shade keeps its height as the words shrink, so it lines up whatever the credit's length.
  const top = box.top + box.height - height - pad;
  context.beginPath();
  context.roundRect(box.left + pad, top, width, height, (PHOTO_RADIUS / 2) * unit);
  context.fillStyle = CREDIT_SHADE;
  context.fill();
  context.fillStyle = CREDIT_TEXT;
  context.textBaseline = 'middle';
  context.fillText(credit, box.left + pad * 2, top + height / 2);
  context.textBaseline = 'alphabetic';
}

/** The least a long name shrinks to, as a share of its size, before it is cut short instead. */
const MIN_NAME_SCALE = 0.8;

/**
 * A species' name, in italic when it is the scientific one, from `left` with its baseline at `top`: a long one
 * shrinks a little to fit, then is cut short.
 * @returns The width it took, in px.
 */
function drawName(drawing: Drawing, subject: PanelSubject, size: number, at: Omit<Box, 'height'>): number {
  const { context, theme, unit } = drawing;
  const fontAt = (textSize: number) => font(theme.serif, textSize * unit, subject.isScientific ? 'italic 600' : '600');
  context.fillStyle = theme.text;
  context.font = fontAt(fittedSize(context, subject.name, at.width, { size, minScale: MIN_NAME_SCALE, fontAt }));
  return drawFitted(context, subject.name, at);
}

/** Writes `text` cut to fit `at`, in the context's font, and returns the width it took. */
function drawFitted(context: CanvasRenderingContext2D, text: string, at: Omit<Box, 'height'>): number {
  const fitted = fitText(context, text, at.width);
  context.fillText(fitted, at.left, at.top);
  return context.measureText(fitted).width;
}

/** The species' record count. */
const recordsText = ({ records }: ShareSpecies) => `${compact(records)} ${records === 1 ? 'record' : 'records'}`;

/** A line of text still loading: a bar where its words will be, from `left` with its baseline at `top`. */
function drawSkeletonLine({ context, theme, unit }: Drawing, size: number, at: Omit<Box, 'height'>) {
  const height = size * 0.7 * unit;
  context.beginPath();
  context.roundRect(at.left, at.top - height, at.width, height, height / 3);
  context.fillStyle = theme.border;
  context.fill();
}

/** The name, records and credit lines under or beside a species' photo, from `left`, the name's baseline at `top`. */
function drawSpeciesLines(drawing: Drawing, species: PanelSpecies, at: Omit<Box, 'height'>) {
  const { context, theme, unit, layout } = drawing;
  const { name, records, credit } = layout.foot;
  const recordsBaseline = at.top + records * 1.5 * unit;
  const creditBaseline = recordsBaseline + credit * 1.5 * unit;
  if (!species) {
    drawSkeletonLine(drawing, name, { ...at, width: at.width * SKELETON_WIDTHS.name });
    drawSkeletonLine(drawing, records, { ...at, top: recordsBaseline, width: at.width * SKELETON_WIDTHS.records });
    drawSkeletonLine(drawing, credit, { ...at, top: creditBaseline, width: at.width * SKELETON_WIDTHS.credit });
    return;
  }
  drawName(drawing, species, name, at);
  context.fillStyle = theme.muted;
  const sansAt = (textSize: number) => font(theme.sans, textSize * unit);
  setFittedFont(context, recordsText(species), at.width, { size: records, fontAt: sansAt });
  context.fillText(fitText(context, recordsText(species), at.width), at.left, recordsBaseline);
  context.fillStyle = theme.subtle;
  if (layout.isWide) context.fillText(creditText(drawing, species, at.width, credit), at.left, creditBaseline);
  else drawStackedCredit(drawing, species, { ...at, top: creditBaseline });
}

/** How far the licence stands below the photographer when stacked, in the credit's own size. */
const STACKED_LINE = 1.4;
/** The least the stacked credit shrinks to, as a share of its size, before it is cut short. */
const MIN_CREDIT_SCALE = 0.7;

/** The photographer over the licence, the first baseline at `top`, both at one size: shrunk to fit, then cut. */
function drawStackedCredit(
  { context, theme, unit, layout }: Drawing,
  { photo }: ShareSpecies,
  at: Omit<Box, 'height'>,
) {
  if (!photo) return;
  const lines = photo.creator ? [creatorText(photo.creator), photo.licence] : [photo.licence];
  const fontAt = (textSize: number) => font(theme.sans, textSize * unit);
  const fitting = { size: layout.foot.credit, minScale: MIN_CREDIT_SCALE, fontAt };
  const size = Math.min(...lines.map((line) => fittedSize(context, line, at.width, fitting)));
  context.font = fontAt(size);
  lines.forEach((line, index) => {
    const baseline = at.top + index * layout.foot.credit * STACKED_LINE * unit;
    context.fillText(fitText(context, line, at.width), at.left, baseline);
  });
}

/** The lines' height under a photo, from the name's capitals to the credit's foot, in the layout's units. */
function linesHeight({ isWide, foot }: Drawing['layout']): number {
  const creditLines = isWide ? 0 : foot.credit * STACKED_LINE;
  return foot.name * 0.8 + foot.records * 1.5 + foot.credit * 1.8 + creditLines;
}

/** The species side by side in `box`, each its photo over its lines. */
function drawSpeciesColumns(drawing: Drawing, species: readonly PanelSpecies[], box: Box) {
  const { unit, layout } = drawing;
  const gap = layout.foot.gap * unit;
  const columnWidth = (box.width - gap * (SPECIES_COUNT - 1)) / SPECIES_COUNT;
  // Under the photo, the gap to the name's capitals, then the lines.
  const photoSide = Math.min(columnWidth, box.height - (layout.foot.name * 0.8 + linesHeight(layout)) * unit);
  const nameBaseline = box.top + photoSide + layout.foot.name * 1.6 * unit;
  species.forEach((one, index) => {
    const left = box.left + index * (columnWidth + gap);
    drawPhoto(drawing, one, { left, top: box.top, width: columnWidth, height: photoSide });
    drawSpeciesLines(drawing, one, { left, top: nameBaseline, width: columnWidth });
  });
}

/** The species one under another in `box`, each its photo beside its lines, hairlines between. */
function drawSpeciesList(drawing: Drawing, species: readonly PanelSpecies[], box: Box) {
  const { unit, layout } = drawing;
  const gap = layout.foot.gap * unit;
  const rowHeight = box.height / SPECIES_COUNT;
  const linesTall = linesHeight(layout) * unit;
  species.forEach((one, index) => {
    const top = box.top + index * rowHeight;
    if (index > 0) drawHairline(drawing, { left: box.left, top: top - gap / 4, width: box.width });
    const photoSide = rowHeight - gap;
    drawPhoto(drawing, one, { left: box.left, top: top + gap / 4, width: photoSide, height: photoSide });
    const left = box.left + photoSide + gap;
    const nameBaseline = top + (rowHeight - linesTall) / 2 + layout.foot.name * 0.8 * unit;
    drawSpeciesLines(drawing, one, { left, top: nameBaseline, width: box.left + box.width - left });
  });
}

/** Says in the middle of `box` that the area has no species. */
function drawNoSpecies({ context, theme, unit, layout }: Drawing, box: Box) {
  context.save();
  context.fillStyle = theme.muted;
  context.font = font(theme.sans, layout.foot.name * unit);
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillText(
    fitText(context, 'No species recorded here', box.width),
    box.left + box.width / 2,
    box.top + box.height / 2,
  );
  context.restore();
}

/**
 * The area's top species in `box`: side by side, or listed one under another.
 * @param species Most-recorded first; nulls while they load.
 */
export function drawTopSpecies(drawing: Drawing, species: readonly PanelSpecies[], box: Box) {
  if (!species.length) drawNoSpecies(drawing, box);
  else if (drawing.layout.isWide) drawSpeciesList(drawing, species, box);
  else drawSpeciesColumns(drawing, species, box);
}

/** A hairline along the top of `box`. */
function drawHairline({ context, theme, unit }: Drawing, box: Pick<Box, 'left' | 'top' | 'width'>) {
  context.fillStyle = theme.border;
  context.fillRect(box.left, box.top, box.width, Math.max(1, HAIRLINE * unit));
}

/** How far a row's baseline sits below its middle, in value sizes, so its text centres in the row. */
const DETAIL_BASELINE_DROP = 0.35;

/** A record's details while it loads: a skeleton row for each detail a record can have. */
export const LOADING_DETAILS: readonly null[] = Array<null>(6).fill(null);
/** How much of a detail row's width its skeleton label and value take. */
const DETAIL_SKELETON_WIDTHS = { label: 0.22, value: 0.4 };

/** A detail row still loading: a bar for its label at the left and one for its value at the right. */
function drawDetailSkeleton(drawing: Drawing, at: Omit<Box, 'height'>) {
  const { unit, layout } = drawing;
  const { records, credit, detailRow } = layout.foot;
  const baseline = at.top + (detailRow / 2 + records * DETAIL_BASELINE_DROP) * unit;
  drawSkeletonLine(drawing, credit, { left: at.left, top: baseline, width: at.width * DETAIL_SKELETON_WIDTHS.label });
  const valueWidth = at.width * DETAIL_SKELETON_WIDTHS.value;
  drawSkeletonLine(drawing, records, { left: at.left + at.width - valueWidth, top: baseline, width: valueWidth });
}

/** One detail row from `at`: its label at the left and its value at the right. */
function drawDetail(drawing: Drawing, detail: RecordDetail, at: Omit<Box, 'height'>) {
  const { context, theme, unit, layout } = drawing;
  const { records, credit, detailRow, gap } = layout.foot;
  const baseline = at.top + (detailRow / 2 + records * DETAIL_BASELINE_DROP) * unit;
  context.fillStyle = theme.subtle;
  context.font = font(theme.sans, credit * unit);
  context.fillText(detail.label, at.left, baseline);
  const valueWidth = at.width - context.measureText(detail.label).width - gap * unit;
  context.fillStyle = theme.text;
  setFittedFont(context, detail.value, valueWidth, { size: records, fontAt: (size) => font(theme.sans, size * unit) });
  context.textAlign = 'right';
  context.fillText(fitText(context, detail.value, valueWidth), at.left + at.width, baseline);
  context.textAlign = 'left';
}

/** How many rows `count` details take in `columns` columns. */
export const detailRows = (count: number, columns: number) => Math.ceil(count / columns);

/**
 * A record's details in `box`, in `columns` columns of label and value rows filled down then across, hairlines
 * between; a null detail is still loading, drawn as a skeleton.
 */
export function drawRecordDetails(
  drawing: Drawing,
  details: readonly (RecordDetail | null)[],
  box: Box,
  columns: number,
) {
  const { unit, layout } = drawing;
  const gap = layout.foot.gap * 2 * unit;
  const columnWidth = (box.width - gap * (columns - 1)) / columns;
  const rows = detailRows(details.length, columns);
  details.forEach((detail, index) => {
    const column = Math.floor(index / rows);
    const row = index % rows;
    const top = box.top + row * layout.foot.detailRow * unit;
    const at = { left: box.left + column * (columnWidth + gap), top, width: columnWidth };
    if (detail) drawDetail(drawing, detail, at);
    else drawDetailSkeleton(drawing, at);
    if (row > 0) drawHairline(drawing, at);
  });
}
