/** The rules: each function takes a run and gives back the next one, so a run can be saved, replayed and tested. */
import { monthOn } from './calendar';
import { encounter, sentenceName } from './encounters';
import { happeningFor, settingOf } from './happenings';
import { grid } from './grid';
import { chance } from './random';
import { hasKin, stopOptions, visitor } from './stop';
import { goalCells, startCell, tripsFrom } from './travel';
import type { Entry, Ending, Game, GiftId, Journey, Outcome, Wildlife, World } from './types';

/** Everything a run is played against. */
export interface Table {
  journey: Journey;
  world: World;
  wildlife: Wildlife;
}

export const FULL_ENERGY = 100;
export const FULL_HEALTH = 3;
/** Chance that a quiet night mends a wound. */
const MEND_CHANCE = 0.6;
const MISS_COST = 2;

const clamp = (value: number, most: number) => Math.max(0, Math.min(most, value));

/** A run about to set off. */
export function newGame(journey: Journey, seed: number, name: string, gift: GiftId): Game {
  const cell = startCell(journey);
  return {
    journey: journey.id,
    seed,
    name,
    gift,
    phase: 'roam',
    turn: 0,
    day: 0,
    cell,
    energy: journey.startEnergy,
    health: FULL_HEALTH,
    path: [cell],
    track: [cell],
    stays: 0,
    met: [],
    eaten: [],
    marks: [],
    used: [],
    diary: [{ day: 0, cell, text: `${name} left ${journey.from.name}.`, weight: 3, tone: 'plain' }],
    options: [],
    happening: null,
    result: null,
    ending: null,
  };
}

const write = (game: Game, text: string, weight: number, tone: Entry['tone']): Game => ({
  ...game,
  diary: [...game.diary, { day: game.day, cell: game.cell, text: text.replaceAll('{name}', game.name), weight, tone }],
});

const finish = (game: Game, ending: Ending): Game => ({ ...game, phase: 'over', ending });

/** Ends the run if the traveller is there, out of energy, or out of time. */
function settle(game: Game, { journey }: Table): Game {
  if (game.energy <= 0) return finish(game, { kind: 'starved' });
  if (goalCells(journey).has(game.cell)) return finish(game, { kind: 'arrived' });
  if (game.day >= journey.deadlineDays) return finish(game, { kind: 'late' });
  return game;
}

const toStop = (game: Game, { journey, world, wildlife }: Table): Game => ({
  ...game,
  phase: 'stop',
  happening: null,
  options: stopOptions(game, journey, world, wildlife),
});

const toNextTurn = (game: Game, table: Table): Game =>
  settle({ ...game, phase: 'roam', happening: null, options: [] }, table);

/** Notes the turn on which the traveller changes hemisphere. */
function crossedEquator(before: Game, after: Game): Game {
  const [from, to] = [grid()[before.cell]!.lat, grid()[after.cell]!.lat];
  if (from > 0 === to > 0 || after.marks.includes('equator')) return after;
  return write({ ...after, marks: [...after.marks, 'equator'] }, '{name} crossed the equator.', 2, 'good');
}

/**
 * Moves to a cell within reach (or stays, for its own cell) and lets the turn's days pass.
 * @returns The same run if the cell is out of reach.
 */
export function travel(game: Game, table: Table, cell: number): Game {
  const trip = tripsFrom(game, table.journey, table.world).get(cell);
  if (game.phase !== 'roam' || !trip) return game;
  const moved: Game = {
    ...game,
    cell,
    turn: game.turn + 1,
    day: game.day + table.journey.turnDays,
    energy: clamp(game.energy - trip.cost, FULL_ENERGY),
    path: [...game.path, cell],
    track: [...game.track, ...trip.steps],
    stays: trip.steps.length ? 0 : game.stays + 1,
    result: null,
  };
  const settled = settle(crossedEquator(game, moved), table);
  if (settled.ending) return settled;
  const happening = happeningFor(settled, settingOf(settled, table.journey, table.world, table.wildlife));
  if (!happening) return toStop(settled, table);
  return { ...settled, phase: 'event', happening, used: [...settled.used, happening.id] };
}

/** Applies what a choice did, and says so. */
function applyOutcome(game: Game, outcome: Outcome, isGood: boolean, cause: string | undefined): Game {
  const energy = clamp(game.energy + (outcome.energy ?? 0), FULL_ENERGY);
  const health = clamp(game.health + (outcome.health ?? 0), FULL_HEALTH);
  const isCostly = (outcome.health ?? 0) < 0 || (outcome.energy ?? 0) <= -8;
  const tone = isGood && !isCostly ? 'good' : 'bad';
  const changed: Game = {
    ...game,
    energy,
    health,
    day: Math.max(0, game.day + (outcome.days ?? 0)),
    marks: outcome.mark ? [...new Set([...game.marks, outcome.mark])] : game.marks,
    result: {
      text: outcome.text.replaceAll('{name}', game.name),
      tone,
      energy: energy - game.energy,
      health: health - game.health,
    },
  };
  const weight = outcome.mark || (outcome.health ?? 0) < 0 ? 3 : 2;
  const told = write(changed, outcome.text, weight, tone);
  if (health > 0) return told;
  const species = game.happening?.speciesKey;
  return finish(told, species === undefined ? { kind: 'lost', to: cause! } : { kind: 'hunted', by: cause! });
}

/** Settles a happening with the choice at `index`. */
export function decide(game: Game, table: Table, index: number): Game {
  const choice = game.happening?.choices[index];
  if (game.phase !== 'event' || !choice) return game;
  const isGood = chance(game.seed, game.turn, game.happening!.id, index) < (choice.chance ?? 1);
  const isMeeting = game.happening!.speciesKey !== undefined;
  const outcome = isGood ? choice.good : choice.bad!;
  const decided = applyOutcome(game, outcome, isGood, game.happening!.cause);
  if (decided.ending) return decided;
  const settled = settle(decided, table);
  if (settled.ending) return settled;
  // Hunters and thieves come as the traveller feeds, so its stop is over; anything else happened on the way to it.
  return isMeeting ? toNextTurn(settled, table) : toStop(settled, table);
}

/** Lies low: safe, and a wound may mend. */
function rest(game: Game, table: Table, energyGain: number): Game {
  const isMending = energyGain > 0 && game.health < FULL_HEALTH && chance(game.seed, game.turn, 'mend') < MEND_CHANCE;
  const text = isMending ? `${game.name} lay low, and a wound mended.` : `${game.name} lay low.`;
  const energy = clamp(game.energy + energyGain, FULL_ENERGY);
  const rested: Game = {
    ...game,
    energy,
    health: game.health + (isMending ? 1 : 0),
    result: { text, tone: 'plain', energy: energy - game.energy, health: isMending ? 1 : 0 },
  };
  return toNextTurn(write(rested, text, isMending ? 1 : 0, 'plain'), table);
}

/** The line a hunt for food leaves in the diary. */
function feedingLine(game: Game, label: string, isKnown: boolean, isCaught: boolean, place: string): string {
  const food = isKnown ? sentenceName(label) : 'something nobody has named here';
  return isCaught ? `${game.name} fed on ${food} in ${place}.` : `${game.name} missed ${food} in ${place}.`;
}

/** Spends the stop on the option at `index`: food may escape, and somebody may be watching. */
export function spendStop(game: Game, table: Table, index: number): Game {
  const option = game.options[index];
  if (game.phase !== 'stop' || !option) return game;
  if (option.kind === 'rest') return rest(game, table, option.energy);
  const { journey, world, wildlife } = table;
  const isCaught = chance(game.seed, game.turn, game.cell, 'catch', index) < option.chance;
  const energy = clamp(game.energy + (isCaught ? option.energy : -MISS_COST), FULL_ENERGY);
  const text = feedingLine(game, option.label, option.kind === 'food', isCaught, world.name(game.cell));
  const isNew = isCaught && option.speciesKey !== undefined && !game.eaten.includes(option.speciesKey);
  const fed = write(
    {
      ...game,
      energy,
      eaten: isNew ? [...game.eaten, option.speciesKey!] : game.eaten,
      met: isNew ? [...new Set([...game.met, option.speciesKey!])] : game.met,
      result: { text, tone: isCaught ? 'good' : 'bad', energy: energy - game.energy, health: 0 },
    },
    text,
    isNew ? 1 : 0,
    isCaught ? 'good' : 'plain',
  );
  const guest = visitor(game, journey, wildlife);
  const isAmongKin = hasKin(wildlife, game.cell, monthOn(journey, game.day));
  const meeting = guest && encounter(fed, journey, guest, isCaught ? option : null, isAmongKin);
  if (!meeting) return toNextTurn(fed, table);
  return { ...fed, phase: 'event', options: [], happening: meeting, met: [...new Set([...fed.met, guest.key])] };
}
