/** Streaks that drift over the globe with the turn's wind. */
import type { Projector } from './globe';
import { cellAt } from './grid';
import type { Weather } from './types';
import { eastNorth, normalise, type Vector } from './vectors';

/** One streak: where it is, the cell it is in, and how long it has left. */
export interface Streak {
  at: Vector;
  cell: number;
  /** Seconds before it fades and starts again somewhere else. */
  left: number;
}

const LIFETIME_S = 3.5;
/** Globe radii a streak drifts each second for each metre a second of wind: far faster than life, to be seen. */
const DRIFT = 0.0042;
/** A streak's length, as the drift of this many seconds. */
const TAIL_S = 0.9;

/** A point anywhere on the globe, evenly spread. */
function anywhere(random: () => number): Vector {
  const up = random() * 2 - 1;
  const [turn, across] = [random() * 2 * Math.PI, Math.sqrt(1 - up ** 2)];
  return [across * Math.cos(turn), across * Math.sin(turn), up];
}

function newStreak(random: () => number): Streak {
  const at = anywhere(random);
  return { at, cell: cellAt(at).index, left: random() * LIFETIME_S };
}

/** Streaks scattered over the globe. */
export const scatter = (count: number, random: () => number = Math.random): Streak[] =>
  Array.from({ length: count }, () => newStreak(random));

/** Where the wind carries a point in some seconds. */
function blown(at: Vector, weather: Weather, seconds: number): Vector {
  const { east, north } = eastNorth(at);
  const [along, up] = [weather.east * DRIFT * seconds, weather.north * DRIFT * seconds];
  return normalise([0, 1, 2].map((axis) => at[axis]! + east[axis]! * along + north[axis]! * up) as unknown as Vector);
}

/** Moves every streak on by some seconds; those that run out start again elsewhere. */
export function drift(
  streaks: readonly Streak[],
  weatherOf: (cell: number) => Weather,
  seconds: number,
  random: () => number = Math.random,
): Streak[] {
  return streaks.map((streak) => {
    if (streak.left <= seconds) return { ...newStreak(random), left: LIFETIME_S };
    const at = blown(streak.at, weatherOf(streak.cell), seconds);
    return { at, cell: cellAt(at, streak.cell).index, left: streak.left - seconds };
  });
}

/** Draws the streaks on the near side, brightest in the middle of their lives. */
export function drawWind(
  context: CanvasRenderingContext2D,
  project: Projector,
  streaks: readonly Streak[],
  weatherOf: (cell: number) => Weather,
  colour: string,
): void {
  context.strokeStyle = colour;
  context.lineCap = 'round';
  context.lineWidth = 1.6;
  for (const { at, cell, left } of streaks) {
    const head = project(at);
    if (head.depth <= 0.1) continue;
    const tail = project(blown(at, weatherOf(cell), -TAIL_S));
    context.globalAlpha = 0.85 * Math.sin((left / LIFETIME_S) * Math.PI);
    context.beginPath();
    context.moveTo(tail.left, tail.top);
    context.lineTo(head.left, head.top);
    context.stroke();
  }
  context.globalAlpha = 1;
}
