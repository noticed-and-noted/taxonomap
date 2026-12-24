/**
 * Plays The Long Way many times with simple players, to see how hard each journey is:
 * `pnpm tsx scripts/long-way/simulate.ts [runs]`. A hasty player heads straight for the end; a careful one weighs the
 * wind, the food and its own energy.
 */
import { readFileSync } from 'node:fs';
import { monthOn } from '~/lib/long-way/calendar';
import { unpackWildlife, unpackWorld } from '~/lib/long-way/data';
import { decide, newGame, spendStop, travel, type Table } from '~/lib/long-way/game';
import { cellAt, cellDistanceKm } from '~/lib/long-way/grid';
import { JOURNEYS } from '~/lib/long-way/journeys';
import { danger, isUncharted, larder } from '~/lib/long-way/stop';
import { tripsFrom, type Trip } from '~/lib/long-way/travel';
import type { Choice, Game, GiftId, StopOption } from '~/lib/long-way/types';
import { toVector } from '~/lib/long-way/vectors';

const DEFAULT_RUNS = 60;
const read = (name: string) => JSON.parse(readFileSync(`public/data/long-way/${name}.json`, 'utf8'));
const world = unpackWorld(read('world'));

interface Player {
  trip(game: Game, table: Table, trips: Trip[]): number;
  option(game: Game, options: StopOption[]): number;
  choice(game: Game, choices: Choice[]): number;
}

const remaining = (table: Table, cell: number) =>
  cellDistanceKm(cell, cellAt(toVector(table.journey.to.lng, table.journey.to.lat)).index);
const best = <Item>(items: readonly Item[], score: (item: Item) => number) =>
  items.reduce((top, item, index) => (score(item) > score(items[top]!) ? index : top), 0);

const hasty: Player = {
  trip: (_item, table, trips) => best(trips, (trip) => -remaining(table, trip.cell)),
  option: () => 0,
  choice: () => 0,
};

const careful: Player = {
  trip(game, table, trips) {
    const { journey, wildlife } = table;
    const month = monthOn(journey, game.day);
    const isHungry = game.energy < 55;
    // One long flight with nothing to eat below: fill up first.
    const isFattening =
      journey.turnDays === 1 && game.energy < 92 && larder(journey, world, wildlife, game.cell, month);
    if (isFattening) return trips.findIndex((trip) => trip.steps.length === 0);
    return best(trips, (trip) => {
      if (trip.cost >= game.energy - 4) return -Infinity;
      const food = isUncharted(world, trip.cell)
        ? 1.2
        : Math.min(3, larder(journey, world, wildlife, trip.cell, month));
      const progress = remaining(table, game.cell) - remaining(table, trip.cell);
      const staleness = trip.steps.length ? 0 : game.stays * 6;
      const daysNeeded = (remaining(table, game.cell) / 300 / journey.reach) * journey.turnDays;
      const hurry = daysNeeded > (journey.deadlineDays - game.day) * 0.75 ? 2.5 : 1;
      return (
        (progress / 45) * hurry -
        trip.cost +
        food * (isHungry ? 7 : 3) -
        danger(wildlife, trip.cell, month) * 12 -
        staleness
      );
    });
  },
  option: (game, options) =>
    game.energy > 90 ? options.length - 1 : best(options, (option) => option.chance * option.energy),
  choice: (game, choices) =>
    best(choices, ({ chance = 1, good, bad }) => {
      const worth = (outcome: Choice['good']) =>
        (outcome.energy ?? 0) + (outcome.health ?? 0) * (game.health === 1 ? 60 : 18) - (outcome.days ?? 0);
      return chance * worth(good) + (1 - chance) * (bad ? worth(bad) : 0);
    }),
};

function play(table: Table, player: Player, seed: number, gift: GiftId): Game {
  let game = newGame(table.journey, seed, 'Pip', gift);
  while (!game.ending) {
    if (game.phase === 'roam') {
      const trips = [...tripsFrom(game, table.journey, world).values()];
      game = travel(game, table, trips[player.trip(game, table, trips)]!.cell);
    } else if (game.phase === 'event') game = decide(game, table, player.choice(game, game.happening!.choices));
    else game = spendStop(game, table, player.option(game, game.options));
  }
  return game;
}

const average = (values: number[]) => Math.round(values.reduce((sum, value) => sum + value, 0) / values.length);
const runs = Number(process.argv[2] ?? DEFAULT_RUNS);
for (const journey of JOURNEYS) {
  const table: Table = { journey, world, wildlife: unpackWildlife(read(journey.id)) };
  for (const [name, player] of Object.entries({ hasty, careful })) {
    const games = Array.from({ length: runs }, (_item, seed) => play(table, player, seed, 'wings'));
    const endings: Record<string, number> = {};
    for (const { ending } of games) endings[ending!.kind] = (endings[ending!.kind] ?? 0) + 1;
    const arrived = games.filter((game) => game.ending!.kind === 'arrived');
    const summary = arrived.length
      ? `turns ${average(arrived.map((game) => game.turn))}, days ${average(arrived.map((game) => game.day))}/${journey.deadlineDays}, energy ${average(arrived.map((game) => game.energy))}, eaten ${average(arrived.map((game) => game.eaten.length))}`
      : `turns ${average(games.map((game) => game.turn))}`;
    console.log(`${journey.id} ${name}: arrived ${Math.round((arrived.length / runs) * 100)}%`, endings, summary);
  }
}
