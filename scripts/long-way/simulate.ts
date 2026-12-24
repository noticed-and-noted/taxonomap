/**
 * Plays The Long Way many times with simple players, to see how hard each journey is:
 * `pnpm tsx scripts/long-way/simulate.ts [runs]`. A hasty player takes one bite and heads straight for the end; a greedy
 * one eats all it can hold; a careful one weighs the wind, the food, its company and the shape it is in.
 */
import { readFileSync } from 'node:fs';
import { monthOn } from '~/lib/long-way/calendar';
import { unpackWildlife, unpackWorld } from '~/lib/long-way/data';
import { decide, learn, newGame, setOff, spendStop, travel, type Table } from '~/lib/long-way/game';
import { cellAt, cellDistanceKm } from '~/lib/long-way/grid';
import { JOURNEYS } from '~/lib/long-way/journeys';
import { isUncharted, larder } from '~/lib/long-way/stop';
import { kmToGo, scoreOf } from '~/lib/long-way/score';
import { keepsCompany, tripsFrom, type Trip } from '~/lib/long-way/travel';
import type { Choice, Game, GiftId, StopOption } from '~/lib/long-way/types';
import { toVector } from '~/lib/long-way/vectors';

const DEFAULT_RUNS = 60;
const read = (name: string) => JSON.parse(readFileSync(`public/data/long-way/${name}.json`, 'utf8'));
const world = unpackWorld(read('world'));

interface Player {
  trip(game: Game, table: Table, trips: Trip[]): number;
  /** The option to spend the stop on, or -1 to set off. */
  option(game: Game, table: Table): number;
  choice(game: Game, choices: Choice[]): number;
}

const remaining = (table: Table, cell: number) =>
  cellDistanceKm(cell, cellAt(toVector(table.journey.to.lng, table.journey.to.lat)).index);
const best = <Item>(items: readonly Item[], score: (item: Item) => number) =>
  items.reduce((top, item, index) => (score(item) > score(items[top]!) ? index : top), 0);
const worth = (option: StopOption) =>
  option.kind === 'food' || option.kind === 'blind'
    ? option.chance * option.energy - (1 - option.chance) * 2 - option.risk * 18
    : 0;

const hasty: Player = {
  trip: (_item, table, trips) => best(trips, (trip) => -remaining(table, trip.cell) - (trip.isPushed ? 1e5 : 0)),
  option(game) {
    if (game.tired >= 75) return game.options.findIndex((option) => option.kind === 'rest');
    return game.deeds ? -1 : 0;
  },
  choice: () => 0,
};

const HUNGRY = 55;

/** Whether there are days to spare at a comfortable pace. */
function hasTime(game: Game, { journey }: Table, spare: number): boolean {
  const legs = kmToGo(journey, game.cell) / 290 / journey.reach;
  return journey.deadlineDays - game.day > legs * (journey.travelDays + spare * journey.stopDays);
}

const careful: Player = {
  trip(game, table, trips) {
    const { journey, wildlife } = table;
    const month = monthOn(journey, game.day);
    return best(trips, (trip) => {
      if (trip.cost >= game.energy - 4) return -Infinity;
      const food = isUncharted(world, trip.cell)
        ? 1.2
        : Math.min(3, larder(journey, world, wildlife, trip.cell, month));
      const progress = remaining(table, game.cell) - remaining(table, trip.cell);
      const parting = game.company && !keepsCompany(journey, game.cell, trip) ? 4 : 0;
      const isLate = !hasTime(game, table, 1.5);
      const tiring = Math.max(0, game.tired + trip.tired - 40) * (isLate ? 0.05 : 0.25);
      const hunger = game.energy < HUNGRY ? 6 : 2;
      return (progress / 45) * (isLate ? 2 : 1) - trip.cost + food * hunger - parting - tiring;
    });
  },
  option(game, table) {
    const join = game.options.findIndex((option) => option.kind === 'join');
    if (join >= 0) return join;
    const isOutward = table.journey.id === 'godwit' && game.turn === 0;
    const canSpare = hasTime(game, table, 1.5) || game.energy < 30;
    const rest = game.options.findIndex((option) => option.kind === 'rest');
    if (rest >= 0 && canSpare && (game.tired > 45 || (game.health < 3 && game.deeds < 4))) return rest;
    const pick = best(game.options, worth);
    const isFull = game.energy >= (isOutward ? 95 : 72);
    return !isFull && canSpare && worth(game.options[pick]!) > (game.energy < 40 ? 1 : 4) ? pick : -1;
  },
  choice: (game, choices) =>
    best(choices, ({ chance = 1, good, bad }) => {
      const value = (outcome: Choice['good']) =>
        (outcome.energy ?? 0) + (outcome.health ?? 0) * (game.health === 1 ? 60 : 18) - (outcome.days ?? 0);
      return chance * value(good) + (1 - chance) * (bad ? value(bad) : 0);
    }),
};

/** Eats whatever is most filling until it is full or the food runs out. */
const greedy: Player = {
  ...hasty,
  option(game, table) {
    if (game.tired >= 75) return hasty.option(game, table);
    const pick = best(game.options, ({ energy }) => energy);
    return game.energy < 95 && game.options[pick]!.energy > 5 ? pick : -1;
  },
};

function play(table: Table, player: Player, seed: number, gift: GiftId): Game {
  let game = newGame(table, seed, 'Pip', gift);
  while (!game.ending) {
    if (game.phase === 'roam') {
      const trips = [...tripsFrom(game, table.journey, world).values()];
      game = travel(game, table, trips[player.trip(game, table, trips)]!.cell);
    } else if (game.phase === 'event') game = decide(game, table, player.choice(game, game.happening!.choices));
    else if (game.phase === 'lesson') game = learn(game, table, 0);
    else {
      const pick = player.option(game, table);
      game = pick < 0 ? setOff(game, table) : spendStop(game, table, pick);
    }
  }
  return game;
}

const average = (values: number[]) => Math.round(values.reduce((sum, value) => sum + value, 0) / values.length);
const runs = Number(process.argv[2] ?? DEFAULT_RUNS);
for (const journey of JOURNEYS) {
  const table: Table = { journey, world, wildlife: unpackWildlife(read(journey.id)) };
  for (const [name, player] of Object.entries({ hasty, greedy, careful })) {
    const games = Array.from({ length: runs }, (_item, seed) => play(table, player, seed, 'wings'));
    const endings: Record<string, number> = {};
    for (const { ending } of games) endings[ending!.kind] = (endings[ending!.kind] ?? 0) + 1;
    const arrived = games.filter((game) => game.ending!.kind === 'arrived');
    const summary = arrived.length
      ? `turns ${average(arrived.map((game) => game.turn))}, days ${average(arrived.map((game) => game.day))}/${journey.deadlineDays}, energy ${average(arrived.map((game) => game.energy))}, eaten ${average(arrived.map((game) => game.eaten.length))}, tired ${average(arrived.map((game) => game.tired))}, score ${average(arrived.map((game) => scoreOf(game, journey)))}`
      : `turns ${average(games.map((game) => game.turn))}`;
    console.log(`${journey.id} ${name}: arrived ${Math.round((arrived.length / runs) * 100)}%`, endings, summary);
  }
}
