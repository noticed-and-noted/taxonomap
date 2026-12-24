/** Draws the globe the game is played on, and what lives and moves on it. */
import { projector, type GlobeView, type Projector } from '~/lib/long-way/globe';
import { grid } from '~/lib/long-way/grid';
import { between, toVector, type Vector } from '~/lib/long-way/vectors';
import { fits } from './habitat';
import { seaRoute } from './routes';
import type { PortPlace, Table, World } from './types';

/** The colours a board is drawn in, read from the page's tokens. */
export interface BoardColours {
  space: string;
  sea: string;
  line: string;
  /** Land it could live on, and land it couldn't. */
  land: string;
  barren: string;
  coast: string;
  text: string;
  accent: string;
  danger: string;
  /** From a few to a crowd. */
  crowd: string[];
}

/** A crowd stands out from the page it is on: palest on the dark theme, darkest on the light one. */
const CROWD_STOPS = { dark: [2, 3, 4, 5, 6, 7], light: [5, 4, 3, 2, 1] };
/** Land cells are drawn a little small, so the sea shows between them. */
const LAND_SIZE = 0.94;
/** A new colony's cell starts this size and grows to fill its place. */
const COLONY_SIZE = 0.45;
/** Points this close to the rim are left out. */
const RIM_DEPTH = 0.03;
const SMOOTH_STEPS = 4;

/** The board's colours as a style has them. */
export function readColours(style: CSSStyleDeclaration): BoardColours {
  const token = (name: string) => style.getPropertyValue(name).trim();
  const stops = CROWD_STOPS[style.colorScheme === 'light' ? 'light' : 'dark'];
  return {
    space: token('--bg'),
    sea: token('--surface'),
    line: token('--border-strong'),
    land: token('--border'),
    barren: token('--surface-2'),
    coast: token('--text-subtle'),
    text: token('--text'),
    accent: token('--accent'),
    danger: token('--danger'),
    crowd: stops.map((stop) => token(`--ramp-${stop}`)),
  };
}

/** Adds a cell's outline to the path, drawn at `size` of its width. */
function traceCell(context: CanvasRenderingContext2D, project: Projector, cell: number, size: number): void {
  const { centre, corners } = grid()[cell]!;
  const middle = project(centre);
  corners.forEach((corner, index) => {
    const spot = project(corner);
    const left = middle.left + (spot.left - middle.left) * size;
    const top = middle.top + (spot.top - middle.top) * size;
    if (index === 0) context.moveTo(left, top);
    else context.lineTo(left, top);
  });
  context.closePath();
}

const isNear = (project: Projector, cell: number) => project(grid()[cell]!.centre).depth > RIM_DEPTH;

/** Strokes a line over the globe, leaving out the parts behind it. */
export function strokeLine(context: CanvasRenderingContext2D, project: Projector, points: readonly Vector[]): void {
  let isDrawing = false;
  context.beginPath();
  for (const point of points) {
    const { left, top, depth } = project(point);
    if (depth <= 0) isDrawing = false;
    else if (isDrawing) context.lineTo(left, top);
    else {
      context.moveTo(left, top);
      isDrawing = true;
    }
  }
  context.stroke();
}

const coastVectors = new WeakMap<World, Vector[][]>();

function coastOf(world: World): Vector[][] {
  const known = coastVectors.get(world) ?? world.coast.map((line) => line.map(([lng, lat]) => toVector(lng, lat)));
  coastVectors.set(world, known);
  return known;
}

/** Draws the sea, the land and its coast: what changes only as the globe turns. */
export function drawGlobe(
  context: CanvasRenderingContext2D,
  view: GlobeView,
  table: Table,
  colours: BoardColours,
): void {
  const project = projector(view);
  context.fillStyle = colours.sea;
  context.strokeStyle = colours.line;
  context.lineWidth = 1.5;
  context.beginPath();
  context.arc(view.middle[0], view.middle[1], view.radius, 0, 2 * Math.PI);
  context.fill();
  context.stroke();
  const land = fits(table);
  for (const [colour, isHome] of [
    [colours.barren, false],
    [colours.land, true],
  ] as const) {
    context.fillStyle = colour;
    context.beginPath();
    table.world.places.forEach(({ cell }, index) => {
      if (land[index]! > 0 === isHome && isNear(project, cell)) traceCell(context, project, cell, LAND_SIZE);
    });
    context.fill();
  }
  context.strokeStyle = colours.coast;
  context.lineWidth = Math.max(0.6, view.radius / 600);
  for (const line of coastOf(table.world)) strokeLine(context, project, line);
}

const stepOf = (crowd: number, steps: number) => Math.min(steps - 1, Math.floor(crowd * steps));

/** Draws the colonies: the fuller, the larger and the more they stand out. */
export function drawColonies(
  context: CanvasRenderingContext2D,
  view: GlobeView,
  { world }: Table,
  population: (index: number) => number,
  colours: BoardColours,
): void {
  const project = projector(view);
  const groups = colours.crowd.map((): { cell: number; size: number }[] => []);
  world.places.forEach(({ cell }, index) => {
    const crowd = population(index);
    if (crowd <= 0 || !isNear(project, cell)) return;
    const size = COLONY_SIZE + (LAND_SIZE - COLONY_SIZE) * Math.min(1, crowd * 1.4);
    groups[stepOf(crowd, groups.length)]!.push({ cell, size });
  });
  groups.forEach((cells, step) => {
    context.fillStyle = colours.crowd[step]!;
    context.beginPath();
    for (const { cell, size } of cells) traceCell(context, project, cell, size);
    context.fill();
  });
}

/** Outlines places: where the real one is, a rival's, or the one being looked at. */
export function outlinePlaces(
  context: CanvasRenderingContext2D,
  view: GlobeView,
  { world }: Table,
  places: Iterable<number>,
  look: { colour: string; width: number },
): void {
  const project = projector(view);
  context.strokeStyle = look.colour;
  context.lineWidth = look.width;
  context.beginPath();
  for (const index of places) {
    const { cell } = world.places[index]!;
    if (isNear(project, cell)) traceCell(context, project, cell, LAND_SIZE - 0.08);
  }
  context.stroke();
}

/** A ship's way as a smooth line from port to port. */
export function shipPath(world: World, from: PortPlace, to: PortPlace): Vector[] {
  const cells = seaRoute(world, world.places[from.place]!.cell, world.places[to.place]!.cell);
  const points = [toVector(from.lng, from.lat), ...cells.slice(1, -1).map((cell) => grid()[cell]!.centre)];
  points.push(toVector(to.lng, to.lat));
  const eased = points.map((point, index) => {
    const [last, next] = [points[index - 1], points[index + 1]];
    return last && next ? between(point, between(last, next, 0.5), 0.6) : point;
  });
  return eased.flatMap((point, index) => {
    const last = eased[index - 1];
    if (!last) return [point];
    return Array.from({ length: SMOOTH_STEPS }, (_item, step) => between(last, point, (step + 1) / SMOOTH_STEPS));
  });
}

/** A ship on its way. */
export interface Voyage {
  path: readonly Vector[];
  isBoarded: boolean;
  /** How far along it is, 0 to 1. */
  progress: number;
}

function drawDot(context: CanvasRenderingContext2D, project: Projector, point: Vector, size: number): void {
  const { left, top, depth } = project(point);
  if (depth <= 0) return;
  context.beginPath();
  context.arc(left, top, size, 0, 2 * Math.PI);
  context.fill();
  context.stroke();
}

/** Draws the ways of the ships in port, those boarded brighter, and the ships on them. */
export function drawVoyages(
  context: CanvasRenderingContext2D,
  view: GlobeView,
  voyages: readonly Voyage[],
  colours: BoardColours,
): void {
  const project = projector(view);
  const unit = Math.max(3, view.radius / 90);
  context.lineCap = 'round';
  for (const { path, isBoarded, progress } of voyages) {
    context.strokeStyle = isBoarded ? colours.accent : colours.text;
    context.globalAlpha = isBoarded ? 1 : 0.55;
    context.lineWidth = isBoarded ? 2.5 : 1.25;
    context.setLineDash(isBoarded ? [] : [2, 5]);
    strokeLine(context, project, path);
    context.setLineDash([]);
    context.globalAlpha = 1;
    context.fillStyle = isBoarded ? colours.accent : colours.text;
    context.strokeStyle = colours.space;
    context.lineWidth = 1.5;
    drawDot(context, project, path.at(-1)!, unit);
    if (isBoarded) drawDot(context, project, path[Math.round(progress * (path.length - 1))]!, unit * 1.3);
  }
}

/** Marks an enemy let loose: a ring closing in on a cross. */
export function drawHunters(
  context: CanvasRenderingContext2D,
  view: GlobeView,
  { world }: Table,
  hunters: readonly number[],
  { colours, beat }: { colours: BoardColours; beat: number },
): void {
  const project = projector(view);
  const unit = Math.max(6, view.radius / 28);
  context.strokeStyle = colours.danger;
  context.lineWidth = 2.5;
  for (const hunter of hunters) {
    const { left, top, depth } = project(grid()[world.places[hunter]!.cell]!.centre);
    if (depth <= RIM_DEPTH) continue;
    context.beginPath();
    context.arc(left, top, unit * (2.2 - beat), 0, 2 * Math.PI);
    context.moveTo(left - unit / 2, top - unit / 2);
    context.lineTo(left + unit / 2, top + unit / 2);
    context.moveTo(left + unit / 2, top - unit / 2);
    context.lineTo(left - unit / 2, top + unit / 2);
    context.stroke();
  }
}
