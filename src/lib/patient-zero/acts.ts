/** What points buy besides traits: a burst of breeding, or being forgotten for a while. Each use costs more. */
import type { ActId, Game } from './types';

export interface Act {
  id: ActId;
  name: string;
  effect: string;
  cost: number;
}

export const ACTS: readonly Act[] = [
  { id: 'swarm', name: 'Swarm', effect: 'Breed and spread half as fast again this turn', cost: 20 },
  { id: 'blend', name: 'Blend in', effect: 'Every country forgets some of what it knew', cost: 18 },
];

const DEARER_EACH_TIME = 8;
/** What is left of everyone's notice, and of the world's alarm, after blending in. */
const REMEMBERED = 0.85;
const ALARM_LEFT = 0.95;

const usesOf = (game: Game, id: ActId) => game.acts.filter((used) => used === id).length;

/** What an act costs now. */
export const actCost = (game: Game, { id, cost }: Act): number => cost + usesOf(game, id) * DEARER_EACH_TIME;

/** Whether an act can be done now: a swarm is once a turn. */
export const canAct = (game: Game, act: Act): boolean =>
  !game.ending && game.points >= actCost(game, act) && !(act.id === 'swarm' && game.isSwarming);

/** The game after an act, or unchanged if it can't be done. */
export function perform(game: Game, id: ActId): Game {
  const act = ACTS.find((known) => known.id === id)!;
  if (!canAct(game, act)) return game;
  const paid = { ...game, points: game.points - actCost(game, act), acts: [...game.acts, id] };
  if (id === 'swarm') return { ...paid, isSwarming: true };
  const notice = Object.entries(game.notice).map(([country, before]) => [country, before * REMEMBERED]);
  return { ...paid, notice: Object.fromEntries(notice), alarm: game.alarm * ALARM_LEFT };
}
