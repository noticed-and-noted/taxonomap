/** The pictures of a finished game: a card with both invasions side by side, and frames of the whole conquest. */
import type { GlobeView } from '~/lib/long-way/globe';
import { grid } from '~/lib/long-way/grid';
import { normalise, toLngLat, type Vector } from '~/lib/long-way/vectors';
import { drawColonies, drawGlobe, type BoardColours } from './board';
import { yearOf } from './calendar';
import { headline, peakShare, percentText, rankOf } from './score';
import type { Game, Table, World } from './types';

/** Tall enough to fill a phone's feed. */
export const CARD_SIZE = { width: 1080, height: 1350 };
/** A frame of the replay, small enough that forty make a file a chat app takes. */
export const FRAME_SIZE = 480;
const MARGIN = 72;
const BIG_GLOBE = { radius: 390, middle: [500, 760] as [number, number] };
const SMALL_GLOBE = { radius: 165, middle: [870, 1130] as [number, number] };
const TITLE_SIZE = 84;
const SMALLEST_TITLE = 48;
const TITLE_LINES = 2;
/** How full a place looks when only "it is here" is known. */
const PRESENT = 0.85;
const TILT_LAT = 12;

export interface CardLook {
  colours: BoardColours;
  fonts: { serif: string; sans: string };
}

/** The way to turn a globe so that these places face the viewer. */
export function facing(world: World, places: readonly number[]): { lng: number; lat: number } {
  const sum = places.reduce(
    (total, index) =>
      grid()[world.places[index]!.cell]!.centre.map((part, axis) => part + total[axis]!) as unknown as Vector,
    [0, 0, 0] as Vector,
  );
  if (Math.hypot(...sum) < 1e-6) return { lng: 0, lat: TILT_LAT };
  const [lng, lat] = toLngLat(normalise(sum));
  return { lng, lat: Math.max(-40, Math.min(40, lat)) };
}

/** Places reached by the end of a turn, for a replay. */
export const reachedBy =
  (game: Game, turn: number) =>
  (index: number): number =>
    game.since[index]! >= 0 && game.since[index]! <= turn ? PRESENT : 0;

/** Places where the real one has been recorded by the end of a turn. */
export const recordedBy =
  ({ world, invader }: Table, turn: number) =>
  (index: number): number => {
    const recorded = world.records[invader.id][index]!;
    return recorded >= 0 && recorded <= turn ? PRESENT : 0;
  };

/** Splits text into lines that fit a width. */
function wrapText(context: CanvasRenderingContext2D, text: string, width: number): string[] {
  const lines = [''];
  for (const word of text.split(' ')) {
    const longer = `${lines.at(-1)} ${word}`.trim();
    if (lines.at(-1) && context.measureText(longer).width > width) lines.push(word);
    else lines[lines.length - 1] = longer;
  }
  return lines;
}

/** Writes the headline as large as fits in two lines, and says how far down it reached. */
function drawTitle(context: CanvasRenderingContext2D, title: string, serif: string): number {
  let size = TITLE_SIZE;
  let lines: string[];
  do {
    context.font = `600 ${size}px ${serif}`;
    lines = wrapText(context, title, CARD_SIZE.width - 2 * MARGIN);
    size -= 6;
  } while (lines.length > TITLE_LINES && size > SMALLEST_TITLE);
  lines.forEach((line, index) => context.fillText(line, MARGIN, MARGIN + 70 + index * (size + 14)));
  return MARGIN + 70 + (lines.length - 1) * (size + 14);
}

function drawOneGlobe(
  context: CanvasRenderingContext2D,
  view: GlobeView,
  table: Table,
  population: (index: number) => number,
  colours: BoardColours,
): void {
  drawGlobe(context, view, table, colours);
  drawColonies(context, view, table, population, colours);
}

const placesWith = (table: Table, population: (index: number) => number) =>
  table.world.places.map((_place, index) => index).filter((index) => population(index) > 0);

/** Draws the card on a canvas of CARD_SIZE: the game's globe, and a small one of the real invasion. */
export function drawCard(context: CanvasRenderingContext2D, game: Game, table: Table, look: CardLook): void {
  const { colours, fonts } = look;
  const yours = reachedBy(game, game.turn);
  const view = facing(table.world, placesWith(table, yours));
  context.fillStyle = colours.space;
  context.fillRect(0, 0, CARD_SIZE.width, CARD_SIZE.height);
  drawOneGlobe(context, { ...view, ...BIG_GLOBE }, table, yours, colours);
  // A ring of the background keeps the small globe apart from the large one behind it.
  context.fillStyle = colours.space;
  context.beginPath();
  context.arc(...SMALL_GLOBE.middle, SMALL_GLOBE.radius + 14, 0, 2 * Math.PI);
  context.fill();
  drawOneGlobe(context, { ...view, ...SMALL_GLOBE }, table, recordedBy(table, game.turn), colours);
  context.fillStyle = colours.text;
  const bottom = drawTitle(context, headline(game, table), fonts.serif);
  context.font = `400 34px ${fonts.sans}`;
  const share = peakShare(game);
  context.fillText(`${rankOf(share)}. Held ${percentText(share)} of its world.`, MARGIN, bottom + 58);
  context.font = `400 28px ${fonts.sans}`;
  context.fillText(`${table.invader.english}, ${yearOf(0)} to ${yearOf(game.turn)}`, MARGIN, CARD_SIZE.height - 90);
  context.fillText('Patient Zero, on Taxonomap', MARGIN, CARD_SIZE.height - 48);
  context.textAlign = 'center';
  context.fillText('The real one', SMALL_GLOBE.middle[0], CARD_SIZE.height - 14);
  context.textAlign = 'start';
}

/** Draws one turn of the replay on a square canvas of FRAME_SIZE, the globe turning slowly as the years pass. */
export function drawFrame(
  context: CanvasRenderingContext2D,
  game: Game,
  table: Table,
  turn: number,
  { colours, fonts }: CardLook,
): void {
  const start = table.world.ports.find(({ id }) => id === game.start)!;
  const view = {
    ...{ lng: ((start.lng + turn * 9 + 540) % 360) - 180, lat: TILT_LAT },
    ...{ radius: FRAME_SIZE * 0.42, middle: [FRAME_SIZE / 2, FRAME_SIZE * 0.53] as [number, number] },
  };
  context.fillStyle = colours.space;
  context.fillRect(0, 0, FRAME_SIZE, FRAME_SIZE);
  drawOneGlobe(context, view, table, reachedBy(game, turn), colours);
  context.fillStyle = colours.text;
  context.font = `600 34px ${fonts.serif}`;
  context.fillText(`${yearOf(turn)}`, 16, 40);
  context.font = `400 15px ${fonts.sans}`;
  context.fillText(`${table.invader.english} · Patient Zero, on Taxonomap`, 16, FRAME_SIZE - 14);
}
