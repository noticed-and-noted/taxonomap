/**
 * The picture a player shares: the question that ended their run, unanswered, and the streak it ended. Portrait, so it
 * fills a phone's story or chat. Drawn in the browser; nothing is uploaded.
 */
import { fitText, font, setFittedFont } from '~/lib/share/canvas';
import type { ShareTheme } from '~/lib/share/compose';
import { drawPhoto, type Box } from '~/lib/share/speciesPanel';
import { loadPhoto, type SharePhoto } from '~/lib/share/topSpecies';
import { photoOf } from './photos';
import { GAME_PATH, type CousinRound } from './run';
import { labelOf, type SpeciesId } from './species';
import { questionTitle, streakWords } from './words';

export const CARD_SIZE = { width: 1080, height: 1350 } as const;

const MARGIN = 64;
const CONTENT_WIDTH = CARD_SIZE.width - 2 * MARGIN;
const GAP = 32;
const CHOICE_WIDTH = (CONTENT_WIDTH - GAP) / 2;
const TOP_BAND = { baseline: 104, size: 44 } as const;
const SUBJECT_BOX: Box = { left: MARGIN, top: 144, width: CONTENT_WIDTH, height: 400 };
const TITLE = { firstBaseline: 620, size: 56, lineHeight: 66, maxLines: 2 } as const;
const CHOICE_TOP = 730;
const CHOICE_HEIGHT = 380;
const CHOICE_NAME = { drop: 48, size: 36 } as const;
const FOOT = { baseline: 1250, size: 34 } as const;
const CREDIT = { baseline: 1306, size: 20 } as const;
/** `drawPhoto` rounds its corners in units of a hundredth of the image's width. */
const DRAWING_UNIT = CARD_SIZE.width / 100;

/** The canvas to draw on, and the page's colours and fonts. */
interface CardDrawing {
  context: CanvasRenderingContext2D;
  theme: ShareTheme;
}

/** What the card shows. */
export interface CousinCardContent {
  round: CousinRound;
  streak: number;
  photos: ReadonlyMap<SpeciesId, SharePhoto | null>;
}

/** Loads the photos of a question's three species; null for one that has none or won't load. */
export async function loadRoundPhotos({ subject, choices }: CousinRound): Promise<Map<SpeciesId, SharePhoto | null>> {
  const ids = [subject, ...choices];
  const photos = await Promise.all(ids.map((id) => loadPhoto(photoOf(id), '800x')));
  return new Map(ids.map((id, index) => [id, photos[index] ?? null]));
}

/** Splits text into lines that fit, the last cut short if there are too many words. */
function wrapText(context: CanvasRenderingContext2D, text: string, maxWidth: number, maxLines: number): string[] {
  const lines = [''];
  for (const word of text.split(' ')) {
    const extended = `${lines.at(-1)} ${word}`.trim();
    const hasRoom = context.measureText(extended).width <= maxWidth || lines.length === maxLines;
    if (hasRoom) lines[lines.length - 1] = extended;
    else lines.push(word);
  }
  return lines.map((line) => fitText(context, line, maxWidth));
}

/** A species' photo, or the word "You" where the player is one of the choices. */
function drawSpecies({ context, theme }: CardDrawing, id: SpeciesId, photo: SharePhoto | null, box: Box) {
  if (id !== 'you') {
    drawPhoto({ context, theme, unit: DRAWING_UNIT }, { name: labelOf(id), isScientific: false, photo }, box);
    return;
  }
  context.fillStyle = theme.accent;
  context.fillRect(box.left, box.top, box.width, box.height);
  context.fillStyle = theme.bg;
  context.font = font(theme.serif, box.height / 3, '600');
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillText(labelOf(id), box.left + box.width / 2, box.top + box.height / 2);
  context.textBaseline = 'alphabetic';
}

/** The game's name at the left and the streak at the right. */
function drawTopBand({ context, theme }: CardDrawing, streak: number) {
  context.font = font(theme.serif, TOP_BAND.size, '600');
  context.fillStyle = theme.text;
  context.textAlign = 'left';
  context.fillText('Closer Cousin', MARGIN, TOP_BAND.baseline);
  context.font = font(theme.sans, FOOT.size, '500');
  context.fillStyle = theme.accent;
  context.textAlign = 'right';
  context.fillText(streakWords(streak), CARD_SIZE.width - MARGIN, TOP_BAND.baseline);
}

function drawQuestion({ context, theme }: CardDrawing, round: CousinRound) {
  context.font = font(theme.serif, TITLE.size, '600');
  context.fillStyle = theme.text;
  context.textAlign = 'left';
  const lines = wrapText(context, questionTitle(round), CONTENT_WIDTH, TITLE.maxLines);
  lines.forEach((line, index) => context.fillText(line, MARGIN, TITLE.firstBaseline + index * TITLE.lineHeight));
}

function drawChoice(drawing: CardDrawing, id: SpeciesId, photo: SharePhoto | null, left: number) {
  const { context, theme } = drawing;
  const box: Box = { left, top: CHOICE_TOP, width: CHOICE_WIDTH, height: CHOICE_HEIGHT };
  drawSpecies(drawing, id, photo, box);
  const name = labelOf(id);
  const fontAt = (size: number) => font(theme.sans, size, '500');
  setFittedFont(context, name, CHOICE_WIDTH, { size: CHOICE_NAME.size, fontAt });
  context.fillStyle = theme.text;
  context.textAlign = 'center';
  const baseline = CHOICE_TOP + CHOICE_HEIGHT + CHOICE_NAME.drop;
  context.fillText(fitText(context, name, CHOICE_WIDTH), left + CHOICE_WIDTH / 2, baseline);
}

/** Where to play, and whose photos these are. */
function drawFoot({ context, theme }: CardDrawing, photos: CousinCardContent['photos'], host: string) {
  context.textAlign = 'left';
  context.font = font(theme.sans, FOOT.size);
  context.fillStyle = theme.muted;
  context.fillText(`${host}${GAME_PATH.replace(/\/$/, '')}`, MARGIN, FOOT.baseline);

  const credits = [...photos.values()].flatMap((photo) => (photo ? [`${photo.creator} (${photo.licence})`] : []));
  if (!credits.length) return;
  const credit = `Photos: ${credits.join(', ')}, iNaturalist`;
  const fontAt = (size: number) => font(theme.sans, size);
  setFittedFont(context, credit, CONTENT_WIDTH, { size: CREDIT.size, fontAt });
  context.fillStyle = theme.subtle;
  context.fillText(fitText(context, credit, CONTENT_WIDTH), MARGIN, CREDIT.baseline);
}

/**
 * Draws the card on a canvas of CARD_SIZE.
 * @param host The site's host, for the address at the foot.
 */
export function drawCousinCard(drawing: CardDrawing, { round, streak, photos }: CousinCardContent, host: string): void {
  const { context, theme } = drawing;
  context.fillStyle = theme.bg;
  context.fillRect(0, 0, CARD_SIZE.width, CARD_SIZE.height);

  drawTopBand(drawing, streak);
  drawSpecies(drawing, round.subject, photos.get(round.subject) ?? null, SUBJECT_BOX);
  drawQuestion(drawing, round);
  round.choices.forEach((id, index) =>
    drawChoice(drawing, id, photos.get(id) ?? null, MARGIN + index * (CHOICE_WIDTH + GAP)),
  );
  drawFoot(drawing, photos, host);
}
