/** What every rule shares: keeping energy and health in bounds, writing the diary, and how one phase leads to the next. */
import { happeningFor, settingOf } from './happenings';
import { FULL_HEALTH, stopOptions } from './stop';
import { goalCells } from './travel';
import type { Ending, Entry, Game, Journey, Outcome, Wildlife, World } from './types';

/** Everything a run is played against. */
export interface Table {
  journey: Journey;
  world: World;
  wildlife: Wildlife;
}

export const FULL_ENERGY = 100;
export const WORN_OUT = 100;

/** Keeps a value between nothing and the most it can be. */
export const clamp = (value: number, most: number) => Math.max(0, Math.min(most, value));

/** Adds a line to the diary, with the traveller's name in it. */
export const write = (game: Game, text: string, weight: number, tone: Entry['tone']): Game => ({
  ...game,
  diary: [...game.diary, { day: game.day, cell: game.cell, text: text.replaceAll('{name}', game.name), weight, tone }],
});

/** Ends the run. */
export const finish = (game: Game, ending: Ending): Game => ({ ...game, phase: 'over', ending });

/** Applies a change to the traveller's body, and shows what it did. */
export function feel(game: Game, change: Pick<Outcome, 'text' | 'energy' | 'health'>, tone: Entry['tone']): Game {
  const energy = clamp(game.energy + (change.energy ?? 0), FULL_ENERGY);
  const health = clamp(game.health + (change.health ?? 0), FULL_HEALTH);
  const text = change.text.replaceAll('{name}', game.name);
  const result = { text, tone, energy: energy - game.energy, health: health - game.health };
  return { ...game, energy, health, result };
}

/** Ends the run if the traveller is there, out of energy, or out of time. */
export function settle(game: Game, { journey }: Table): Game {
  if (game.energy <= 0) return finish(game, { kind: 'starved' });
  if (goalCells(journey).has(game.cell)) return finish(game, { kind: 'arrived' });
  if (game.day >= journey.deadlineDays) return finish(game, { kind: 'late' });
  return game;
}

/** Leaves the stop, or whatever happened, to choose where next. */
export const toRoam = (game: Game, table: Table): Game =>
  settle({ ...game, phase: 'roam', happening: null, options: [] }, table);

/** Stops where it is, or goes straight on where there is nowhere to stop. */
export function toStop(game: Game, table: Table): Game {
  const { journey, world, wildlife } = table;
  const options = stopOptions(game, journey, world, wildlife);
  if (options.length === 0) return toRoam(game, table);
  return settle({ ...game, phase: 'stop', happening: null, options }, table);
}

/** Lets anything that happens on the way happen before the stop. */
export function toArrival(game: Game, table: Table): Game {
  const happening = happeningFor(game, settingOf(game, table.journey, table.world, table.wildlife));
  if (!happening) return toStop(game, table);
  return { ...game, phase: 'event', happening, used: [...game.used, happening.id] };
}
