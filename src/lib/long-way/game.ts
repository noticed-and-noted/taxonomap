/** The rules: each function takes a run and gives back the next one, so a run can be saved, replayed and tested. */
import { grid } from './grid';
import { lessonOf, lessonOffers, powersOf } from './powers';
import { chance } from './random';
import { PATIENCE } from './feeding';
import { progress } from './score';
import { FULL_HEALTH } from './stop';
import { keepsCompany, startCell, tripsFrom, type Trip } from './travel';
import { clamp, feel, finish, FULL_ENERGY, settle, toArrival, toRoam, toStop, WORN_OUT, write } from './turn';
import type { Table } from './turn';
import type { Game, GiftId, Outcome } from './types';

export { setOff, spendStop } from './feeding';
export { FULL_ENERGY, type Table } from './turn';
export { FULL_HEALTH } from './stop';

/** Shares of the way at which there is something to learn. */
const MILESTONES = [0.2, 0.45, 0.7];
/** Energy lost at once that counts as a bad outcome. */
const COSTLY = -8;

/** A run about to set off: it starts at a stop, with time to feed first. */
export function newGame(table: Table, seed: number, name: string, gift: GiftId): Game {
  const { journey } = table;
  const cell = startCell(journey);
  const game: Game = {
    journey: journey.id,
    ...{ seed, name, gift, cell },
    phase: 'roam',
    ...{ turn: 0, day: 0, energy: journey.startEnergy, health: FULL_HEALTH, tired: 0 },
    ...{ company: 0, patience: 0, notice: 0, deeds: 0, plate: [], practice: {}, lessons: [], offers: [] },
    ...{ path: [cell], dates: [0], track: [cell], met: [], eaten: [], marks: [], used: [], options: [] },
    diary: [{ day: 0, cell, text: `${name} left ${journey.from.name}.`, weight: 3, tone: 'plain' }],
    ...{ happening: null, result: null, ending: null },
  };
  return toStop(game, table);
}

/** Notes the turn on which the traveller changes hemisphere. */
function crossedEquator(before: Game, after: Game): Game {
  const [from, to] = [grid()[before.cell]!.lat, grid()[after.cell]!.lat];
  if (from > 0 === to > 0 || after.marks.includes('equator')) return after;
  return write({ ...after, marks: [...after.marks, 'equator'] }, '{name} crossed the equator.', 2, 'good');
}

/** Parts it from company that goes another way, and starts their patience again if they come along. */
function withCompany(before: Game, after: Game, { journey }: Table, trip: Trip): Game {
  if (before.company === 0) return after;
  if (keepsCompany(journey, before.cell, trip)) return { ...after, patience: PATIENCE + powersOf(before).patience };
  const text = `{name} went its own way, without the ${journey.company!.word}.`;
  return write(feel({ ...after, company: 0, patience: 0 }, { text }, 'plain'), text, 1, 'plain');
}

/** Being worn out right through costs a wound. */
function withWear(game: Game): Game {
  if (game.tired < WORN_OUT) return game;
  const text = '{name} went on past the end of its strength, and was hurt.';
  const worn = write(feel(game, { text, health: -1 }, 'bad'), text, 3, 'bad');
  return worn.health > 0 ? worn : finish(worn, { kind: 'lost', to: 'exhaustion' });
}

/** The run at the end of a trip, before anything happens there. */
function arrive(game: Game, table: Table, trip: Trip): Game {
  const isWaiting = trip.steps.length === 0;
  const day = game.day + table.journey.travelDays;
  const moved: Game = {
    ...game,
    ...{ cell: trip.cell, turn: game.turn + 1, day, result: null, notice: 0, deeds: 0 },
    energy: clamp(game.energy - trip.cost, FULL_ENERGY),
    tired: clamp(game.tired + trip.tired, WORN_OUT),
    plate: isWaiting ? game.plate : [],
    path: [...game.path, trip.cell],
    dates: [...game.dates, day],
    track: [...game.track, ...trip.steps],
  };
  const settled = settle(crossedEquator(game, moved), table);
  return settled.ending ? settled : withWear(withCompany(game, settled, table, trip));
}

/**
 * Moves to a cell within reach (or waits, for its own cell) and lets the days pass.
 * @returns The same run if the cell is out of reach.
 */
export function travel(game: Game, table: Table, cell: number): Game {
  const trip = tripsFrom(game, table.journey, table.world).get(cell);
  if (game.phase !== 'roam' || !trip) return game;
  const arrived = arrive(game, table, trip);
  if (arrived.ending) return arrived;
  const covered = progress(table.journey, game.path[0]!, cell);
  const due = MILESTONES.filter((milestone) => covered >= milestone).length;
  if (due <= game.lessons.length) return toArrival(arrived, table);
  return { ...arrived, phase: 'lesson', offers: lessonOffers(arrived, table.journey) };
}

/** Learns the lesson at `index`, then goes on with the turn. */
export function learn(game: Game, table: Table, index: number): Game {
  const id = game.offers[index];
  if (game.phase !== 'lesson' || !id) return game;
  const text = `{name} learnt something: ${lessonOf(id).name.toLowerCase()}.`;
  return toArrival(write({ ...game, lessons: [...game.lessons, id], offers: [] }, text, 1, 'good'), table);
}

/** Applies what a choice did, and says so. */
function applyOutcome(game: Game, outcome: Outcome, isGood: boolean, cause: string | undefined): Game {
  const isHurt = (outcome.health ?? 0) < 0;
  const tone = isGood && !isHurt && (outcome.energy ?? 0) > COSTLY ? 'good' : 'bad';
  const changed: Game = {
    ...feel(game, outcome, tone),
    day: Math.max(0, game.day + (outcome.days ?? 0)),
    marks: outcome.mark ? [...new Set([...game.marks, outcome.mark])] : game.marks,
  };
  const told = write(changed, outcome.text, outcome.mark || isHurt ? 3 : 2, tone);
  if (told.health > 0) return told;
  const isHunter = game.happening?.speciesKey !== undefined;
  return finish(told, isHunter ? { kind: 'hunted', by: cause! } : { kind: 'lost', to: cause! });
}

/** Settles a happening with the choice at `index`. */
export function decide(game: Game, table: Table, index: number): Game {
  const choice = game.happening?.choices[index];
  if (game.phase !== 'event' || !choice) return game;
  const isGood = chance(game.seed, game.turn, game.deeds, game.happening!.id, index) < (choice.chance ?? 1);
  const isMeeting = game.happening!.speciesKey !== undefined;
  const decided = applyOutcome(game, isGood ? choice.good : choice.bad!, isGood, game.happening!.cause);
  if (decided.ending) return decided;
  // Hunters and thieves come as the traveller feeds, and end its stop; anything else happened on the way to it.
  return isMeeting ? toRoam(decided, table) : toStop(decided, table);
}
