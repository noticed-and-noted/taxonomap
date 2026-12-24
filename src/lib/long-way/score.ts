/** What a run is worth, and what it is remembered for. */
import { daylightHours } from './calendar';
import { cellDistanceKm, cellAt, grid } from './grid';
import type { Ending, Game, Journey } from './types';
import { toVector } from './vectors';

const ARRIVAL = 1000;
const PER_DAY_EARLY = 8;
const PER_ENERGY = 4;
const PER_HEALTH = 60;
const PER_SPECIES = 30;
const PER_MARK = 50;
const COMPANION_HOME = 200;
/** What getting all the way would be worth to a traveller that didn't. */
const PROGRESS = 700;

/** Kilometres a run has covered, cell by cell. */
export const kmTravelled = (track: readonly number[]): number =>
  track.slice(1).reduce((sum, cell, index) => sum + cellDistanceKm(track[index]!, cell), 0);

/** The cell a journey ends in. */
export const endCell = (journey: Journey): number => cellAt(toVector(journey.to.lng, journey.to.lat)).index;

/** Kilometres still to go, as the crow flies. */
export const kmToGo = (journey: Journey, cell: number): number => cellDistanceKm(cell, endCell(journey));

/** The share of the way covered, 0 to 1, by how much nearer the end is than at the start. */
export function progress(journey: Journey, start: number, cell: number): number {
  return Math.max(0, Math.min(1, 1 - kmToGo(journey, cell) / kmToGo(journey, start)));
}

/** One line of the score. */
export interface ScoreLine {
  label: string;
  points: number;
}

/** How a finished run scored, line by line. */
export function scoreLines(game: Game, journey: Journey): ScoreLine[] {
  const hasArrived = game.ending?.kind === 'arrived';
  const lines: ScoreLine[] = hasArrived
    ? [
        { label: 'Got there', points: ARRIVAL },
        { label: 'Days to spare', points: Math.max(0, journey.deadlineDays - game.day) * PER_DAY_EARLY },
        { label: 'Energy left', points: Math.round(game.energy) * PER_ENERGY },
        { label: 'Still in one piece', points: game.health * PER_HEALTH },
        { label: 'Brought the youngster', points: game.marks.includes('companion') ? COMPANION_HOME : 0 },
      ]
    : [{ label: 'Distance covered', points: Math.round(progress(journey, game.path[0]!, game.cell) * PROGRESS) }];
  const marks = game.marks.filter((mark) => mark !== 'companion');
  return [
    ...lines,
    { label: 'Kinds eaten', points: game.eaten.length * PER_SPECIES },
    { label: 'Ringed, charted or over the equator', points: marks.length * PER_MARK },
  ].filter((line) => line.points > 0);
}

/** A finished run's score. */
export const scoreOf = (game: Game, journey: Journey): number =>
  scoreLines(game, journey).reduce((sum, line) => sum + line.points, 0);

/** Hours of daylight seen, day by day, at the latitude of each turn's stop. */
export function daylightSeen(game: Game, journey: Journey): number {
  const hours = game.path.slice(1).map((cell, index) => {
    const [left, arrived] = [game.dates[index]!, game.dates[index + 1]!];
    return daylightHours(journey, left, grid()[cell]!.lat) * Math.max(0, arrived - left);
  });
  return Math.round(hours.reduce((sum, value) => sum + value, 0));
}

/** How a run ended, as a headline. */
export function headline(name: string, ending: Ending, day: number): string {
  switch (ending.kind) {
    case 'arrived':
      return `${name} made it in ${day} days`;
    case 'late':
      return `${name} ran out of season`;
    case 'starved':
      return `${name} ran out of energy`;
    case 'hunted':
      return `${name} was eaten by ${ending.by}`;
    case 'lost':
      return `${name} was finished off by ${ending.to}`;
  }
}
