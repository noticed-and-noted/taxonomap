/** How an invader grows and spreads over land in a turn. */
import { chance } from '~/lib/long-way/random';
import { fits } from './habitat';
import type { Game, Table } from './types';

const RESTLESS = 1.35;
const BIG_BROODS = 1.4;
const LEAP_BONUS = 0.1;
/** Colonies thinner than this send nobody on. */
const LEAST_CROWD = 0.3;
const NEW_COLONY = 0.1;
/** Lying low, it breeds and spreads this much. */
const LOW_SPREAD = 0.35;
const SWARM_SPREAD = 1.5;
/** Fewer than this is nobody. */
const LEAST_POPULATION = 0.02;

/** How fast it breeds and spreads this turn against usual. */
const paceOf = (game: Game, isLow: boolean) => (isLow ? LOW_SPREAD : 1) * (game.isSwarming ? SWARM_SPREAD : 1);

/** Each colony a turn older: growing towards what its land can feed, fast at first and slower as it fills. */
function grown(game: Game, table: Table, isLow: boolean): number[] {
  const land = fits(table, game.traits);
  const pace = table.invader.growth * (game.traits.includes('litters') ? BIG_BROODS : 1) * paceOf(game, isLow);
  return game.population.map((crowd, index) => {
    if (crowd < LEAST_POPULATION) return 0;
    const room = Math.max(0, land[index]! - crowd);
    return Math.min(1, crowd + pace * (0.25 + crowd) * room * 2);
  });
}

/** The places two steps from another. */
function beyond({ world }: Table, index: number): number[] {
  const { neighbours } = world.places[index]!;
  const near = new Set([index, ...neighbours]);
  return [...new Set(neighbours.flatMap((next) => world.places[next]!.neighbours))].filter((next) => !near.has(next));
}

/** Every colony after a turn of growing and spreading. */
export function spreadOverLand(game: Game, table: Table, isLow: boolean): number[] {
  const land = fits(table, game.traits);
  const next = grown(game, table, isLow);
  const reach = table.invader.spread * (game.traits.includes('restless') ? RESTLESS : 1) * paceOf(game, isLow);
  const leap = (table.invader.leap + (game.traits.includes('leaps') ? LEAP_BONUS : 0)) * paceOf(game, isLow);
  const settle = (from: number, to: number, odds: number, how: string) => {
    if (next[to]! > 0 || land[to] === 0) return;
    const luck = chance(game.seed, game.turn, how, from, to);
    if (luck < odds * game.population[from]! * (0.4 + 0.6 * land[to]!)) next[to] = NEW_COLONY;
  };
  game.population.forEach((crowd, index) => {
    if (crowd < LEAST_CROWD) return;
    for (const to of table.world.places[index]!.neighbours) settle(index, to, reach, 'spread');
    if (leap > 0) for (const to of beyond(table, index)) settle(index, to, leap / 2, 'leap');
  });
  return next;
}
