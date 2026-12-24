/** Draws the board: every cell in view, coloured by what the traveller would find there this month. */
import { daylightHours, hasMonth, monthOn } from './calendar';
import { projector, type GlobeView, type Projector } from './globe';
import { grid, type Cell } from './grid';
import { canFeed, isUncharted, larder } from './stop';
import type { Journey, Wildlife, World } from './types';
import { toVector, type Vector } from './vectors';

/** How a cell is drawn. */
export type CellKind = 'ice' | 'plain-land' | 'plain-sea' | 'uncharted' | 'poor' | `food-${number}`;

/** The colours a board is drawn in, read from the page's tokens or fixed for a picture. */
export interface BoardColours {
  space: string;
  sea: string;
  land: string;
  line: string;
  coast: string;
  ice: string;
  text: string;
  accent: string;
  /** From few kinds of food to many. */
  food: string[];
}

/** Kinds of food recorded in a cell at which each step of the ramp starts. */
const FOOD_STEPS = [1, 2, 3, 5, 7, 10];
/** Cells are drawn a little small, so the board shows between them. */
const CELL_SHARE = 0.93;
/** Hours of daylight below which a cell counts as dark. */
const DARK_HOURS = 2;
const MOSTLY_LAND = 5;
const TOP_STEP = FOOD_STEPS.length;

/** The step of the food ramp for a number of kinds, from 1. */
export const foodStep = (kinds: number): number => FOOD_STEPS.filter((step) => kinds >= step).length;

/** How to draw a cell in a month. */
export function cellKind(journey: Journey, world: World, wildlife: Wildlife, cell: number, month: number): CellKind {
  if (hasMonth(world.ice.get(cell), month)) return 'ice';
  if (!canFeed(journey, world, cell)) return world.land[cell]! > MOSTLY_LAND ? 'plain-land' : 'plain-sea';
  const kinds = larder(journey, world, wildlife, cell, month);
  if (kinds > 0) return `food-${foodStep(kinds)}`;
  return isUncharted(world, cell) ? 'uncharted' : 'poor';
}

/** Every cell's kind on a day, and the cells too dark to see in. */
export interface BoardState {
  kinds: CellKind[];
  dark: boolean[];
}

/** Works out the board for a day; it changes only with the month and the light, so keep it between frames. */
export function boardState(journey: Journey, world: World, wildlife: Wildlife, day: number): BoardState {
  const month = monthOn(journey, day);
  return {
    kinds: grid().map(({ index }) => cellKind(journey, world, wildlife, index, month)),
    dark: grid().map(({ lat }) => daylightHours(journey, day, lat) < DARK_HOURS),
  };
}

/** Adds a cell's outline to the path, drawn towards its middle by `share`. */
export function traceCell(context: CanvasRenderingContext2D, project: Projector, cell: Cell, share = CELL_SHARE): void {
  const middle = project(cell.centre);
  cell.corners.forEach((corner, index) => {
    const spot = project(corner);
    const left = middle.left + (spot.left - middle.left) * share;
    const top = middle.top + (spot.top - middle.top) * share;
    if (index === 0) context.moveTo(left, top);
    else context.lineTo(left, top);
  });
  context.closePath();
}

function fillOf(kind: CellKind, colours: BoardColours): string {
  switch (kind) {
    case 'ice':
      return colours.ice;
    case 'plain-land':
      return colours.land;
    case 'plain-sea':
    case 'poor':
      return colours.sea;
    case 'uncharted':
      return colours.space;
    default:
      return colours.food[Math.min(TOP_STEP, Number(kind.slice('food-'.length))) - 1]!;
  }
}

/** The cells on the near side, grouped by how they are drawn, so each colour is filled once. */
function cellsInView(project: Projector, state: BoardState): Map<CellKind, Cell[]> {
  const groups = new Map<CellKind, Cell[]>();
  for (const cell of grid()) {
    if (project(cell.centre).depth <= 0.02) continue;
    const kind = state.kinds[cell.index]!;
    const group = groups.get(kind);
    if (group) group.push(cell);
    else groups.set(kind, [cell]);
  }
  return groups;
}

function fillCells(context: CanvasRenderingContext2D, project: Projector, cells: readonly Cell[]): void {
  context.beginPath();
  for (const cell of cells) traceCell(context, project, cell);
  context.fill();
}

/** Marks uncharted cells with an outline and a dot, so they read as blanks rather than as sea. */
function drawUncharted(context: CanvasRenderingContext2D, project: Projector, cells: readonly Cell[], view: GlobeView) {
  context.lineWidth = 1;
  context.beginPath();
  for (const cell of cells) traceCell(context, project, cell);
  context.stroke();
  const size = Math.max(0.6, view.radius / 420);
  context.beginPath();
  for (const cell of cells) {
    const { left, top } = project(cell.centre);
    context.moveTo(left + size, top);
    context.arc(left, top, size, 0, 2 * Math.PI);
  }
  context.stroke();
}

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

/** Draws the coast light over dark, so it shows on bright cells and dim ones alike. */
function drawCoast(
  context: CanvasRenderingContext2D,
  project: Projector,
  world: World,
  colours: BoardColours,
  width: number,
): void {
  context.lineJoin = 'round';
  for (const [colour, lineWidth] of [
    [colours.space, width * 3.2],
    [colours.coast, width],
  ] as const) {
    context.strokeStyle = colour;
    context.lineWidth = lineWidth;
    for (const line of coastOf(world)) strokeLine(context, project, line);
  }
}

/** Draws the whole board: space around it is left clear. */
export function drawBoard(
  context: CanvasRenderingContext2D,
  view: GlobeView,
  world: World,
  state: BoardState,
  colours: BoardColours,
): void {
  const project = projector(view);
  context.fillStyle = colours.space;
  context.strokeStyle = colours.line;
  context.lineWidth = 1.5;
  context.beginPath();
  context.arc(view.middle[0], view.middle[1], view.radius, 0, 2 * Math.PI);
  context.fill();
  context.stroke();
  const groups = cellsInView(project, state);
  for (const [kind, cells] of groups) {
    context.fillStyle = fillOf(kind, colours);
    if (kind === 'uncharted') drawUncharted(context, project, cells, view);
    else fillCells(context, project, cells);
  }
  context.fillStyle = colours.space;
  context.globalAlpha = 0.5;
  fillCells(
    context,
    project,
    [...groups.values()].flat().filter((cell) => state.dark[cell.index]),
  );
  context.globalAlpha = 1;
  drawCoast(context, project, world, colours, Math.max(0.75, view.radius / 500));
}
