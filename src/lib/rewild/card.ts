/** The picture of a finished valley: the place as it stands in year 50, whose it is, and what lasted. */
import type { ValleyColours } from './colours';
import type { Game } from './game';
import { drawScene, type Stage } from './scene';
import type { Legacy } from './score';

export const CARD_SIZE = { width: 1080, height: 1350 };
const SCENE_HEIGHT = 860;
const MARGIN = 64;
const TITLE_SIZE = 76;
const SMALLEST_TITLE = 40;
const TITLE_STEP = 4;

export interface CardFonts {
  serif: string;
  sans: string;
}

/** Whose valley it is, as a title. */
export const titleOf = (name: string, valley: string): string => `${name}’s ${valley}`;

/** What became of it, in a sentence. */
export const summaryOf = ({ living, lasting }: Legacy): string =>
  living === 0
    ? 'Nothing was living there after 50 years.'
    : `${living} species after 50 years. ${lasting} still there 50 years after that, with nobody looking after them.`;

function wrap(pen: CanvasRenderingContext2D, text: string, width: number): string[] {
  const lines: string[] = [''];
  for (const word of text.split(' ')) {
    const longer = `${lines.at(-1)} ${word}`.trim();
    if (lines.at(-1) && pen.measureText(longer).width > width) lines.push(word);
    else lines[lines.length - 1] = longer;
  }
  return lines;
}

/** Draws the whole picture on a canvas of CARD_SIZE. */
export function drawCard(
  pen: CanvasRenderingContext2D,
  stage: Stage,
  game: Game,
  legacy: Legacy,
  { colours, fonts }: { colours: ValleyColours; fonts: CardFonts },
): void {
  const { width, height } = CARD_SIZE;
  drawScene(pen, stage, { year: game.now, time: 0, picked: null }, colours, { width, height: SCENE_HEIGHT });
  pen.fillStyle = colours.page;
  pen.fillRect(0, SCENE_HEIGHT, width, height - SCENE_HEIGHT);
  pen.fillStyle = colours.animal;

  const title = titleOf(game.name, stage.valley.name);
  let size = TITLE_SIZE;
  pen.font = `600 ${size}px ${fonts.serif}`;
  while (size > SMALLEST_TITLE && pen.measureText(title).width > width - 2 * MARGIN) {
    size -= TITLE_STEP;
    pen.font = `600 ${size}px ${fonts.serif}`;
  }
  pen.fillText(title, MARGIN, SCENE_HEIGHT + 104);

  pen.fillStyle = colours.picked;
  pen.font = `600 44px ${fonts.sans}`;
  pen.fillText(`${legacy.verdict}. ${legacy.score.toLocaleString('en-GB')} points`, MARGIN, SCENE_HEIGHT + 178);

  pen.fillStyle = colours.animal;
  pen.font = `400 36px ${fonts.sans}`;
  wrap(pen, summaryOf(legacy), width - 2 * MARGIN).forEach((line, index) =>
    pen.fillText(line, MARGIN, SCENE_HEIGHT + 246 + index * 48),
  );
  pen.font = `400 28px ${fonts.sans}`;
  pen.fillText('Rewild, on Taxonomap', MARGIN, height - 44);
}
