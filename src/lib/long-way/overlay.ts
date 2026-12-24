/** Draws what moves or changes over the board: the way travelled, where it can go next, its kind, a rival and itself. */
import type { BoardColours } from './board';
import { strokeLine, traceCell } from './board';
import { headingOnCanvas, projector, type GlobeView, type Projector } from './globe';
import { grid } from './grid';
import { SHAPES } from './shapes';
import type { JourneyId } from './types';
import { between, type Vector } from './vectors';

/** What to draw over the board. */
export interface Scene {
  traveller: JourneyId;
  /** Cells passed through so far, the last being where it is or is heading. */
  track: readonly number[];
  /** Where it is between the track's last two cells, 0 to 1, as it moves. */
  moved: number;
  reach: readonly number[];
  /** Cells it can only get to by pushing on. */
  pushes: readonly number[];
  /** The way to the cell being looked at, from where the traveller is; empty for none. */
  preview: readonly number[];
  kin: readonly number[];
  goal: number;
  /** Another player's path up to the same turn. */
  ghost: readonly number[] | null;
  /** A slow beat from 0 to 1, for the goal's ring. */
  beat: number;
}

const SMOOTH_STEPS = 6;
/** The outline's box is about this wide. */
const SHAPE_SIZE = 130;

const centreOf = (cell: number): Vector => grid()[cell]!.centre;

/** Rounds the zigzag that a way from cell to cell makes, keeping its two ends. */
function rounded(points: readonly Vector[]): Vector[] {
  return points.map((point, index) => {
    const [before, after] = [points[index - 1], points[index + 1]];
    return before && after ? between(point, between(before, after, 0.5), 0.5) : point;
  });
}

/** The way through some cells as a smooth line over the globe. */
export function pathPoints(cells: readonly number[]): Vector[] {
  const points = rounded(cells.map(centreOf));
  return points.flatMap((point, index) => {
    const last = points[index - 1];
    if (!last) return [point];
    return Array.from({ length: SMOOTH_STEPS }, (_item, step) => between(last, point, (step + 1) / SMOOTH_STEPS));
  });
}

/** Where the traveller is, part of the way into its last step, and the point it is heading for. */
export function whereabouts(track: readonly number[], moved: number): { at: Vector; towards: Vector } {
  const end = centreOf(track.at(-1)!);
  const start = track.length > 1 ? centreOf(track.at(-2)!) : null;
  // Before the first move it faces north.
  if (!start) return { at: end, towards: [0, 0, 1] };
  if (moved < 1) return { at: between(start, end, moved), towards: end };
  // It has arrived: keep facing the way it came in, by looking as far beyond.
  return { at: end, towards: [0, 1, 2].map((axis) => 2 * end[axis]! - start[axis]!) as unknown as Vector };
}

function outlineCells(context: CanvasRenderingContext2D, project: Projector, cells: readonly number[]): void {
  context.beginPath();
  for (const index of cells) {
    const cell = grid()[index]!;
    if (project(cell.centre).depth > 0.05) traceCell(context, project, cell);
  }
}

function drawDots(context: CanvasRenderingContext2D, project: Projector, cells: readonly number[], size: number): void {
  context.beginPath();
  for (const cell of cells) {
    const { left, top, depth } = project(centreOf(cell));
    if (depth <= 0.05) continue;
    context.moveTo(left + size, top);
    context.arc(left, top, size, 0, 2 * Math.PI);
  }
  context.fill();
}

function drawGoal(context: CanvasRenderingContext2D, project: Projector, view: GlobeView, scene: Scene): void {
  const { left, top, depth } = project(centreOf(scene.goal));
  if (depth <= 0) return;
  const unit = Math.max(5, view.radius / 45);
  for (const ring of [unit, unit * (1 + scene.beat * 1.6)]) {
    context.globalAlpha = ring === unit ? 1 : 1 - scene.beat;
    context.beginPath();
    context.arc(left, top, ring, 0, 2 * Math.PI);
    context.stroke();
  }
  context.globalAlpha = 1;
}

/** Draws a traveller's outline at a point, turned to face another. */
export function drawTraveller(
  context: CanvasRenderingContext2D,
  project: Projector,
  traveller: JourneyId,
  place: { at: Vector; towards: Vector },
  look: { size: number; fill: string; edge: string },
): void {
  const { left, top, depth } = project(place.at);
  if (depth <= 0) return;
  context.save();
  context.translate(left, top);
  context.rotate(headingOnCanvas(project, place.at, place.towards));
  context.scale(look.size / SHAPE_SIZE, look.size / SHAPE_SIZE);
  const outline = new Path2D(SHAPES[traveller]);
  context.lineWidth = 14;
  context.lineJoin = 'round';
  context.strokeStyle = look.edge;
  context.stroke(outline);
  context.fillStyle = look.fill;
  context.fill(outline);
  context.restore();
}

function drawGhost(
  context: CanvasRenderingContext2D,
  project: Projector,
  scene: Scene & { ghost: readonly number[] },
  colours: BoardColours,
  size: number,
): void {
  context.strokeStyle = colours.text;
  context.globalAlpha = 0.7;
  context.setLineDash([3, 5]);
  strokeLine(context, project, pathPoints(scene.ghost));
  context.setLineDash([]);
  drawTraveller(context, project, scene.traveller, whereabouts(scene.ghost, 1), {
    size: size * 0.8,
    fill: colours.text,
    edge: colours.space,
  });
  context.globalAlpha = 1;
}

/** Highlights where the traveller can go, and the way to the cell being looked at. */
function drawChoices(context: CanvasRenderingContext2D, project: Projector, scene: Scene, colours: BoardColours): void {
  context.strokeStyle = colours.text;
  context.lineWidth = 1.5;
  outlineCells(context, project, scene.reach);
  context.stroke();
  context.lineWidth = 1;
  context.setLineDash([2, 3]);
  outlineCells(context, project, scene.pushes);
  context.stroke();
  context.setLineDash([]);
  const target = scene.preview.at(-1);
  if (target === undefined) return;
  context.strokeStyle = colours.accent;
  context.lineWidth = 3.5;
  outlineCells(context, project, [target]);
  context.stroke();
  context.setLineDash([2, 6]);
  context.lineCap = 'round';
  strokeLine(context, project, pathPoints([scene.track.at(-1)!, ...scene.preview]));
  context.setLineDash([]);
}

/** The track up to where the traveller is now. */
function trail(scene: Scene): Vector[] {
  const points = pathPoints(scene.moved < 1 ? scene.track.slice(0, -1) : scene.track);
  return scene.moved < 1 ? [...points, whereabouts(scene.track, scene.moved).at] : points;
}

/** Draws everything over the board. */
export function drawOverlay(
  context: CanvasRenderingContext2D,
  view: GlobeView,
  scene: Scene,
  colours: BoardColours,
): void {
  const project = projector(view);
  const size = Math.max(26, Math.min(54, view.radius / 9));
  context.fillStyle = colours.text;
  drawDots(context, project, scene.kin, Math.max(1.2, view.radius / 210));
  if (scene.moved >= 1) drawChoices(context, project, scene, colours);
  context.strokeStyle = colours.accent;
  context.lineWidth = 2;
  drawGoal(context, project, view, scene);
  if (scene.ghost?.length) drawGhost(context, project, { ...scene, ghost: scene.ghost }, colours, size);
  const points = trail(scene);
  context.lineCap = 'round';
  context.lineJoin = 'round';
  for (const [width, colour] of [
    [5, colours.space],
    [2.5, colours.accent],
  ] as const) {
    context.lineWidth = width;
    context.strokeStyle = colour;
    strokeLine(context, project, points);
  }
  drawTraveller(context, project, scene.traveller, whereabouts(scene.track, scene.moved), {
    size,
    fill: colours.accent,
    edge: colours.space,
  });
}
