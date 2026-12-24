/** The picture of a finished run: the globe with its route, how it ended, and the link to race it. */
import { drawBoard, type BoardColours, type BoardState } from './board';
import type { GlobeView } from './globe';
import { grid } from './grid';
import { drawOverlay } from './overlay';
import { endCell, headline, kmTravelled } from './score';
import type { Table } from './game';
import { capitalise, withArticle } from './encounters';
import type { Game } from './types';
import { normalise, toLngLat, type Vector } from './vectors';

/** Tall enough to fill a phone's feed. */
export const CARD_SIZE = { width: 1080, height: 1350 };
const MARGIN = 72;
const GLOBE_RADIUS = 440;
const GLOBE_MIDDLE = 800;
const TITLE_SIZE = 84;
const SMALLEST_TITLE = 44;
const TITLE_LINES = 2;

export interface CardFonts {
  serif: string;
  sans: string;
}

/** The view that faces the middle of a route. */
export function viewOfRoute(path: readonly number[], radius: number, middle: [number, number]): GlobeView {
  const sum = path.reduce(
    (total, cell) => grid()[cell]!.centre.map((part, axis) => part + total[axis]!) as unknown as Vector,
    [0, 0, 0] as Vector,
  );
  const [lng, lat] = toLngLat(normalise(sum));
  return { lng, lat, radius, middle };
}

/** Splits text into lines that fit a width. */
export function wrapText(context: CanvasRenderingContext2D, text: string, width: number): string[] {
  const lines: string[] = [''];
  for (const word of text.split(' ')) {
    const longer = `${lines.at(-1)} ${word}`.trim();
    if (lines.at(-1) && context.measureText(longer).width > width) lines.push(word);
    else lines[lines.length - 1] = longer;
  }
  return lines;
}

/** Writes the headline as large as fits in two lines, and says how far down it reached. */
function drawTitle(context: CanvasRenderingContext2D, title: string, fonts: CardFonts): number {
  let size = TITLE_SIZE;
  let lines: string[];
  do {
    context.font = `600 ${size}px ${fonts.serif}`;
    lines = wrapText(context, title, CARD_SIZE.width - 2 * MARGIN);
    size -= 6;
  } while (lines.length > TITLE_LINES && size > SMALLEST_TITLE);
  lines.forEach((line, index) => context.fillText(line, MARGIN, MARGIN + 70 + index * (size + 14)));
  return MARGIN + 70 + (lines.length - 1) * (size + 14);
}

/** Draws the globe with the whole route on it. */
function drawRoute(
  context: CanvasRenderingContext2D,
  game: Game,
  { journey, world }: Table,
  state: BoardState,
  colours: BoardColours,
): void {
  const view = viewOfRoute(game.path, GLOBE_RADIUS, [CARD_SIZE.width / 2, GLOBE_MIDDLE]);
  drawBoard(context, view, world, state, colours);
  const still = { moved: 1, reach: [], pushes: [], preview: [], kin: [], ghost: null, beat: 0 };
  const scene = { ...still, traveller: game.journey, track: game.track, goal: endCell(journey) };
  drawOverlay(context, view, scene, colours);
}

/** Draws the whole picture on a canvas of CARD_SIZE. */
export function drawCard(
  context: CanvasRenderingContext2D,
  game: Game,
  table: Table,
  state: BoardState,
  { colours, fonts, score }: { colours: BoardColours; fonts: CardFonts; score: number },
): void {
  context.fillStyle = colours.space;
  context.fillRect(0, 0, CARD_SIZE.width, CARD_SIZE.height);
  drawRoute(context, game, table, state, colours);
  context.fillStyle = colours.text;
  const bottom = drawTitle(context, headline(game.name, game.ending!, game.day), fonts);
  context.font = `400 34px ${fonts.sans}`;
  context.globalAlpha = 0.75;
  const distance = Math.round(kmTravelled(game.track)).toLocaleString('en-GB');
  const traveller = capitalise(withArticle(table.journey.animal));
  context.fillText(`${traveller}. ${distance} km, ${score.toLocaleString('en-GB')} points.`, MARGIN, bottom + 58);
  context.font = `400 28px ${fonts.sans}`;
  context.fillText('The Long Way, on Taxonomap', MARGIN, CARD_SIZE.height - 48);
  context.globalAlpha = 1;
}
