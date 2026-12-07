/**
 * The share image's species panel: the area's most-recorded species with a large photo, its credit inset, then the
 * next ones as rows with theirs under the record count. Down the image's right side the rows go under the first;
 * along the bottom they go beside it. A record open in Explore's list takes the panel instead: its photo and names, then
 * its details. Sizes are in hundredths of the image's width, as the rest of the image's.
 */
import { compact, initials } from '~/lib/format';
import { drawSurface, fitText, fittedSize, font, HAIRLINE, type Drawing } from './canvas';
import type { ShareRecord, RecordDetail } from './record';
import { CENTRED_FOCUS, type PhotoFocus, type ShareSpecies } from './topSpecies';

/** The panel's sizes; `lead` is the top species' text and `row` the others'. */
export interface SpeciesPanelLayout {
  /** Along the bottom of the image, rather than down its right side. */
  isAlongBottom: boolean;
  width: number;
  pad: number;
  gap: number;
  /** The most a row's photo may be across. */
  maxThumb: number;
  lead: { textHeight: number; name: number; records: number; credit: number };
  row: { name: number; records: number; credit: number };
}

/** The share of the panel its rows take. */
const ROWS_SHARE = 0.5;
const ROW_COUNT = 4;
const PHOTO_RADIUS = 0.8;
const CREDIT_PAD = 0.6;
/** How dark the photo is behind its inset credit, as on the app's own photos (`LicenceBadge`). */
const CREDIT_SHADE = 'rgb(0 0 0 / 0.6)';
const CREDIT_TEXT = '#fff';

/** A species as the panel shows it: null while it loads, drawn as a skeleton. */
export type PanelSpecies = ShareSpecies | null;

/** What the large photo and the name under it show: the top species, or the record. */
type PanelSubject = Pick<ShareSpecies, 'name' | 'isScientific' | 'photo'>;

/** The line under the lead's name: a species' records, or a record's scientific name. */
interface Subline {
  text: string;
  isScientific: boolean;
}

/** The panel while its species load. */
export const LOADING_SPECIES: readonly PanelSpecies[] = Array<null>(ROW_COUNT + 1).fill(null);

/** How much of a line's width its skeleton takes, for the name, the records and the credit. */
const SKELETON_WIDTHS = { name: 0.7, records: 0.4, credit: 0.55 };

/** A rectangle, in px. */
export interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** The photographer and licence; only a long name is cut short, never the licence. */
function creditText({ context }: Drawing, { photo }: PanelSubject, maxWidth: number): string {
  if (!photo) return '';
  if (!photo.creator) return photo.licence;
  const licence = ` · ${photo.licence}`;
  return fitText(context, `© ${photo.creator}`, maxWidth - context.measureText(licence).width) + licence;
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

/** The photo, cropped to cover a rounded box at its focus; the name's initials when there is none, or a plain block while loading. */
function drawPhoto({ context, theme, unit }: Drawing, species: PanelSubject | null, box: Box) {
  const { left, top, width, height } = box;
  context.save();
  context.beginPath();
  context.roundRect(left, top, width, height, PHOTO_RADIUS * unit);
  context.fillStyle = theme.border;
  context.fill();
  const photo = species?.photo;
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
  } else if (species) {
    context.fillStyle = theme.muted;
    context.font = font(theme.serif, Math.min(width, height) / 3, '600');
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText(initials(species.name), left + width / 2, top + height / 2);
  }
  context.restore();
}

/** The lead photo's credit, on a shade inside its bottom left corner. */
function drawInsetCredit(drawing: Drawing, species: PanelSubject, size: number, box: Box) {
  const { context, theme, unit } = drawing;
  const pad = CREDIT_PAD * unit;
  context.font = font(theme.sans, size * unit);
  const credit = creditText(drawing, species, box.width - pad * 4);
  if (!credit) return;
  const width = context.measureText(credit).width + pad * 2;
  const height = size * unit + pad * 2;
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
 * A species' name, in italic when it is the scientific one, from `left` with its baseline at `baseline`: a long one
 * shrinks a little to fit, then is cut short.
 */
function drawName(drawing: Drawing, species: PanelSubject, size: number, at: Omit<Box, 'height'>) {
  const { context, theme, unit } = drawing;
  const fontAt = (textSize: number) => font(theme.serif, textSize * unit, species.isScientific ? 'italic 600' : '600');
  context.fillStyle = theme.text;
  context.font = fontAt(fittedSize(context, species.name, at.width, { size, minScale: MIN_NAME_SCALE, fontAt }));
  return drawFitted(context, species.name, at);
}

/** Writes `text` cut to fit `at`, in the context's font, and returns the width it took. */
function drawFitted(context: CanvasRenderingContext2D, text: string, at: Omit<Box, 'height'>) {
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

/**
 * The top species or the record: its photo across the panel with the credit inset, then its name and a line under it.
 * @param species Null while it loads, drawn as a skeleton.
 * @returns The baseline of its last line, in px.
 */
function drawLead(drawing: Drawing, species: PanelSubject | null, subline: Subline | null, box: Box): number {
  const panel = drawing.layout.panel;
  const { unit } = drawing;
  const { textHeight, name, records, credit } = panel.lead;
  const photoBox = { ...box, height: box.height - textHeight * unit };
  drawPhoto(drawing, species, photoBox);
  drawing.leadPhoto = photoBox;
  const nameBaseline = photoBox.top + photoBox.height + name * 1.4 * unit;
  const recordsBaseline = nameBaseline + records * 1.5 * unit;
  if (!species) {
    const { left, width } = box;
    drawSkeletonLine(drawing, name, { left, top: nameBaseline, width: width * SKELETON_WIDTHS.name });
    drawSkeletonLine(drawing, records, { left, top: recordsBaseline, width: width * SKELETON_WIDTHS.records });
    return recordsBaseline;
  }
  drawInsetCredit(drawing, species, credit, photoBox);
  drawName(drawing, species, name, { left: box.left, top: nameBaseline, width: box.width });
  if (!subline) return nameBaseline;
  drawSubline(drawing, subline, records, { left: box.left, top: recordsBaseline, width: box.width });
  return recordsBaseline;
}

/** The line under a name, a scientific name in italic serif, from `left` with its baseline at `top`. */
function drawSubline({ context, theme, unit }: Drawing, subline: Subline, size: number, at: Omit<Box, 'height'>) {
  context.fillStyle = theme.muted;
  context.font = subline.isScientific ? font(theme.serif, size * 1.1 * unit, 'italic') : font(theme.sans, size * unit);
  return drawFitted(context, subline.text, at);
}

/** One of the other species: its photo, then its name, records and photo credit beside it. */
function drawRow(drawing: Drawing, species: PanelSpecies, panel: SpeciesPanelLayout, box: Box) {
  const { context, theme, unit } = drawing;
  const { name, records, credit } = panel.row;
  const thumb = Math.min(box.height - panel.gap * unit, panel.maxThumb * unit);
  const top = box.top + (box.height - thumb) / 2;
  drawPhoto(drawing, species, { left: box.left, top, width: thumb, height: thumb });
  const left = box.left + thumb + panel.gap * unit;
  const width = box.left + box.width - left;
  const middle = top + thumb / 2;
  const nameBaseline = middle - name * 0.55 * unit;
  const recordsBaseline = middle + records * 0.75 * unit;
  const creditBaseline = recordsBaseline + credit * 1.55 * unit;
  if (!species) {
    drawSkeletonLine(drawing, name, { left, top: nameBaseline, width: width * SKELETON_WIDTHS.name });
    drawSkeletonLine(drawing, records, { left, top: recordsBaseline, width: width * SKELETON_WIDTHS.records });
    drawSkeletonLine(drawing, credit, { left, top: creditBaseline, width: width * SKELETON_WIDTHS.credit });
    return;
  }
  drawName(drawing, species, name, { left, top: nameBaseline, width });
  context.fillStyle = theme.muted;
  context.font = font(theme.sans, records * unit);
  context.fillText(fitText(context, recordsText(species), width), left, recordsBaseline);
  context.fillStyle = theme.subtle;
  context.font = font(theme.sans, credit * unit);
  context.fillText(creditText(drawing, species, width), left, creditBaseline);
}

/**
 * Where the first species, the hairline after it and the rows go in a panel of `width` by `height` px.
 * @param leadWidth How wide the first goes along the bottom, in px; half the panel by default.
 */
function panelBoxes(
  { unit, layout }: Drawing,
  width: number,
  height: number,
  leadWidth = width * (1 - ROWS_SHARE) - layout.panel.pad * unit * 2,
): Record<'lead' | 'divider' | 'rows', Box> {
  const pad = layout.panel.pad * unit;
  const line = Math.max(1, HAIRLINE * unit);
  const inner = { left: pad, top: pad, width: width - pad * 2, height: height - pad * 2 };
  if (layout.panel.isAlongBottom) {
    const rowsLeft = leadWidth + pad * 3;
    return {
      lead: { ...inner, width: rowsLeft - pad * 3 },
      divider: { ...inner, left: rowsLeft - pad, width: line },
      rows: { ...inner, left: rowsLeft, width: width - pad - rowsLeft },
    };
  }
  const rowsTop = height * (1 - ROWS_SHARE);
  return {
    lead: { ...inner, height: rowsTop - pad * 2 },
    divider: { ...inner, top: rowsTop - pad / 2, height: line },
    rows: { ...inner, top: rowsTop, height: height - rowsTop - pad / 2 },
  };
}

/** The hairline between the lead and what follows it. */
function drawDivider({ context, theme }: Drawing, divider: Box) {
  context.fillStyle = theme.border;
  context.fillRect(divider.left, divider.top, divider.width, divider.height);
}

/** The most details a record shows: each takes a share of the rows' space when they would overflow it. */
const DETAIL_SLOTS = 6;
/** A detail row's height, in value sizes. */
const DETAIL_ROW_SIZES = 2.6;
/** How far a row's baseline sits below its middle, in value sizes, so its text centres in the row. */
const DETAIL_BASELINE_DROP = 0.35;

/** How tall each detail row is in `box`, in px. */
function detailRowHeight({ unit, layout }: Drawing, box: Box): number {
  return Math.min(box.height / DETAIL_SLOTS, layout.panel.row.records * DETAIL_ROW_SIZES * unit);
}

/** A record's details as rows, the label at the left and the value at the right, with hairlines between. */
function drawDetails(drawing: Drawing, details: readonly RecordDetail[], box: Box) {
  const { context, theme, unit, layout } = drawing;
  const { records, credit } = layout.panel.row;
  const rowHeight = detailRowHeight(drawing, box);
  const hairline = Math.max(1, HAIRLINE * unit);
  details.forEach((detail, index) => {
    const top = box.top + index * rowHeight;
    if (index > 0) drawDivider(drawing, { ...box, top, height: hairline });
    const baseline = top + rowHeight / 2 + records * DETAIL_BASELINE_DROP * unit;
    context.fillStyle = theme.subtle;
    context.font = font(theme.sans, credit * unit);
    context.fillText(detail.label, box.left, baseline);
    const valueWidth = box.width - context.measureText(detail.label).width - layout.panel.gap * unit;
    context.fillStyle = theme.text;
    context.font = font(theme.sans, records * unit);
    context.textAlign = 'right';
    context.fillText(fitText(context, detail.value, valueWidth), box.left + box.width, baseline);
    context.textAlign = 'left';
  });
}

/**
 * How tall a record's panel along the bottom is for its details, in the layout's units: shorter with fewer, down to a
 * floor that keeps its photo a fair size, and never taller than the species panel.
 */
export function recordTrayHeight(panel: SpeciesPanelLayout, detailCount: number): number {
  const detailsHeight = detailCount * panel.row.records * DETAIL_ROW_SIZES + panel.pad * 2;
  return Math.min(MAX_RECORD_TRAY_HEIGHT, Math.max(MIN_RECORD_TRAY_HEIGHT, detailsHeight));
}

/** The record panel's tallest and shortest along the bottom, in the layout's units; the tallest is the species panel's. */
const MAX_RECORD_TRAY_HEIGHT = 37;
const MIN_RECORD_TRAY_HEIGHT = 28;
/** The record's photo along the bottom, as wide for its height as most photos are, but no narrower than this share. */
const RECORD_PHOTO_ASPECT = 3 / 2;
const MIN_RECORD_LEAD_SHARE = 0.36;

/** How wide the record's photo and names go along the bottom, in px: as the photo's height allows, within limits. */
function recordLeadWidth({ unit, layout }: Drawing, width: number, height: number): number {
  const { pad, lead } = layout.panel;
  const photoHeight = height - (pad * 2 + lead.textHeight) * unit;
  const halfWidth = width * (1 - ROWS_SHARE) - pad * unit * 2;
  return Math.min(halfWidth, Math.max(width * MIN_RECORD_LEAD_SHARE, photoHeight * RECORD_PHOTO_ASPECT));
}

/** The record panel's height: down the image's side it ends under its last detail; along the bottom it fills the tray. */
function detailsPanelHeight(drawing: Drawing, record: ShareRecord, rows: Box, height: number): number {
  const { unit, layout } = drawing;
  if (layout.panel.isAlongBottom) return height;
  const detailsBottom = rows.top + record.details.length * detailRowHeight(drawing, rows);
  return Math.min(height, detailsBottom + layout.panel.pad * unit);
}

/** The space from the names' last line to the details' when they leave room for the timeline, as in the tray. */
const DETAILS_LINE_HEIGHT = 1.6;

/**
 * The record's panel, at most `height` px tall, its top left at the origin: its photo and names, then its details.
 * @param hasAside Whether to keep the space under the details for the timeline, as Analyse's species does.
 * @returns That space, or null without one.
 */
export function drawRecordPanel(drawing: Drawing, record: ShareRecord, height: number, hasAside = false): Box | null {
  const { unit, layout } = drawing;
  const width = layout.panel.width * unit;
  const leadWidth = layout.panel.isAlongBottom ? recordLeadWidth(drawing, width, height) : undefined;
  const boxes = panelBoxes(drawing, width, height, leadWidth);
  drawSurface(drawing, width, hasAside ? height : detailsPanelHeight(drawing, record, boxes.rows, height));
  const subline = record.scientificName ? { text: record.scientificName, isScientific: true } : null;
  const namesBaseline = drawLead(drawing, record, subline, boxes.lead);
  if (!hasAside) {
    drawDivider(drawing, boxes.divider);
    drawDetails(drawing, record.details, boxes.rows);
    return null;
  }
  // The details' values alone on one line under the names, as in the tray, so the timeline has the room.
  const textSize = layout.panel.row.records * unit;
  const baseline = namesBaseline + layout.panel.lead.records * DETAILS_LINE_HEIGHT * unit;
  drawing.context.fillStyle = drawing.theme.text;
  drawing.context.font = font(drawing.theme.sans, textSize);
  drawFitted(drawing.context, detailValues(record), { ...boxes.rows, top: baseline });
  // A hairline between the names and the timeline, as the tray has beside them.
  const dividerTop = baseline + layout.panel.gap * 2 * unit;
  drawDivider(drawing, { ...boxes.rows, top: dividerTop, height: Math.max(1, HAIRLINE * unit) });
  const asideTop = dividerTop + layout.panel.gap * 2 * unit;
  // The timeline's labels sit on its foot, so it stops a pad short of the rows' to keep them off the panel's edge.
  const asideBottom = boxes.rows.top + boxes.rows.height - layout.panel.pad * unit;
  return { ...boxes.rows, top: asideTop, height: asideBottom - asideTop };
}

/** The details' values on one line, without their labels. */
const detailValues = ({ details }: ShareRecord) => details.map((detail) => detail.value).join(' · ');

/** The tray's photo, as wide for its height as most photos are. */
const TRAY_PHOTO_ASPECT = 4 / 3;

/** The photo's credit written out under the tray's names; empty without a photo. */
function trayCredit({ photo }: ShareRecord): string {
  if (!photo) return '';
  return photo.creator ? `Image by ${photo.creator} · ${photo.licence}` : `Image · ${photo.licence}`;
}

/** The tray's names, details and photo credit, one under another, centred as a block on its middle; returns the widest line's width. */
function drawTrayNames(drawing: Drawing, subject: ShareRecord, at: Omit<Box, 'top' | 'height'>, middle: number) {
  const { context, theme, unit, layout } = drawing;
  const { name, records } = layout.panel.lead;
  const { credit } = layout.panel.row;
  const sciBelow = subject.scientificName ? records * 1.6 : 0;
  const detailsBelow = sciBelow + records * 1.6;
  const creditBelow = detailsBelow + credit * 1.7;
  // From the top of the name's capitals to the foot of the credit.
  const nameBaseline = middle - ((creditBelow + credit * 0.2 - name * 0.7) / 2) * unit;
  const widths = [drawName(drawing, subject, name, { ...at, top: nameBaseline })];
  if (subject.scientificName) {
    const subline = { text: subject.scientificName, isScientific: true };
    widths.push(drawSubline(drawing, subline, records, { ...at, top: nameBaseline + sciBelow * unit }));
  }
  const details = detailValues(subject);
  context.fillStyle = theme.text;
  context.font = font(theme.sans, records * unit);
  widths.push(drawFitted(context, details, { ...at, top: nameBaseline + detailsBelow * unit }));
  context.fillStyle = theme.subtle;
  context.font = font(theme.sans, credit * unit);
  widths.push(drawFitted(context, trayCredit(subject), { ...at, top: nameBaseline + creditBelow * unit }));
  return Math.max(...widths);
}

/** The least the tray keeps beside the names for the timeline, in hundredths of the image width. */
const MIN_ASIDE_WIDTH = 16;

/**
 * Analyse's species along the bottom, `height` px tall, its top left at the origin: its photo, then beside it its
 * names, its details (the years) and the photo's credit.
 * @param hasAside Whether to keep the space right of the names, behind a hairline, for the timeline.
 * @returns That space, or null without one.
 */
export function drawSpeciesTray(drawing: Drawing, subject: ShareRecord, height: number, hasAside = false) {
  const { unit, layout } = drawing;
  const { pad, gap } = layout.panel;
  const width = layout.panel.width * unit;
  drawSurface(drawing, width, height);
  const inner = { top: pad * unit, height: height - pad * 2 * unit };
  const photoBox = { ...inner, left: pad * unit, width: inner.height * TRAY_PHOTO_ASPECT };
  drawPhoto(drawing, subject, photoBox);
  const namesLeft = photoBox.left + photoBox.width + gap * 2 * unit;
  const namesRight = width - (hasAside ? MIN_ASIDE_WIDTH : pad) * unit;
  const namesWidth = drawTrayNames(drawing, subject, { left: namesLeft, width: namesRight - namesLeft }, height / 2);
  if (!hasAside) return null;
  const dividerLeft = namesLeft + namesWidth + gap * 2 * unit;
  drawDivider(drawing, { ...inner, left: dividerLeft, width: Math.max(1, HAIRLINE * unit) });
  const asideLeft = dividerLeft + gap * 2 * unit;
  return { ...inner, left: asideLeft, width: width - pad * unit - asideLeft };
}

/** Says in the middle of a panel `width` by `height` px that the area has no species. */
function drawNoSpecies({ context, theme, unit, layout }: Drawing, width: number, height: number) {
  const pad = layout.panel.pad * unit;
  context.save();
  context.fillStyle = theme.muted;
  context.font = font(theme.sans, layout.panel.row.name * unit);
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillText(fitText(context, 'No species recorded here', width - pad * 2), width / 2, height / 2);
  context.restore();
}

/**
 * The one species the filter picks, alone on a card `width` by `height` px, its top left at the origin: its photo,
 * then its name and records.
 * @param species The area's species, of which only the first is drawn; a null while it loads.
 */
export function drawLoneSpecies(drawing: Drawing, species: readonly PanelSpecies[], width: number, height: number) {
  drawSurface(drawing, width, height);
  const [lead] = species;
  if (lead === undefined) {
    drawNoSpecies(drawing, width, height);
    return;
  }
  const pad = drawing.layout.panel.pad * drawing.unit;
  const box = { left: pad, top: pad, width: width - pad * 2, height: height - pad * 2 };
  drawLead(drawing, lead, lead && { text: recordsText(lead), isScientific: false }, box);
}

/**
 * The panel, `height` px tall, its top left at the origin.
 * @param species The area's top species, most-recorded first; nulls while they load.
 */
export function drawSpeciesPanel(drawing: Drawing, species: readonly PanelSpecies[], height: number) {
  const { unit, layout } = drawing;
  const { panel } = layout;
  const width = panel.width * unit;
  drawSurface(drawing, width, height);
  const [lead, ...others] = species;
  if (lead === undefined) {
    drawNoSpecies(drawing, width, height);
    return;
  }
  const boxes = panelBoxes(drawing, width, height);
  drawLead(drawing, lead, lead && { text: recordsText(lead), isScientific: false }, boxes.lead);
  drawDivider(drawing, boxes.divider);
  const rowHeight = boxes.rows.height / ROW_COUNT;
  others.forEach((other, index) =>
    drawRow(drawing, other, panel, { ...boxes.rows, top: boxes.rows.top + index * rowHeight, height: rowHeight }),
  );
}
