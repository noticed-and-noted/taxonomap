/**
 * How hard Rewild is: `pnpm exec tsx scripts/rewild/simulate.ts [verbose]` plays every valley with players of different
 * sense and prints how they score. Run it after changing a rule or a cast.
 */
import { readFile } from 'node:fs/promises';
import { fedOf, fitOf } from '~/lib/rewild/ecology';
import { cull, choose, isOver, livingIn, newGame, play, release, wait, type Game, type Table } from '~/lib/rewild/game';
import { isPlant, KIND_RULES } from '~/lib/rewild/kinds';
import { chance } from '~/lib/rewild/random';
import { legacyOf } from '~/lib/rewild/score';
import type { Wildlife } from '~/lib/rewild/types';
import { VALLEYS } from '~/lib/rewild/valleys';

const RUNS = 40;
const GOOD_ENOUGH = 0.7;
const TOO_MANY = 0.55;

/** The moves a player makes before the next year. */
type Player = (game: Game, table: Table) => string[];

const costOf = ({ cast }: Table, place: number) => KIND_RULES[cast[place]!.kind].cost;

/** Buys whatever chance offers, ready or not. */
const rusher: Player = (game, table) => {
  const missing = table.cast.map((_species, place) => place).filter((place) => game.now.numbers[place] === 0);
  const pick = missing[Math.floor(chance(game.seed, game.moves.length, 'pick') * missing.length)];
  return pick !== undefined && costOf(table, pick) <= game.money ? [release(pick)] : [];
};

/** Releases only what the land and larder are ready for, cheapest first. */
const patient: Player = (game, table) => {
  const { numbers, land } = game.now;
  const ready = table.cast.flatMap((species, place) => {
    const isReady =
      numbers[place] === 0 &&
      fitOf(species, land).fit >= GOOD_ENOUGH &&
      (isPlant(species.kind) || fedOf(species, numbers) >= GOOD_ENOUGH);
    return isReady ? [place] : [];
  });
  const next = ready.toSorted((left, right) => costOf(table, left) - costOf(table, right))[0];
  return next !== undefined && costOf(table, next) <= game.money ? [release(next)] : [];
};

/** As patient, and keeps the biggest eaters down. */
const keeper: Player = (game, table) => {
  const herds = table.cast.flatMap(({ kind, bite = KIND_RULES[kind].bite }, place) =>
    kind === 'grazer' && bite > 0.3 && game.now.numbers[place]! > TOO_MANY ? [cull(place)] : [],
  );
  return [...herds, ...patient(game, table)];
};

function run(table: Table, seed: number, player: Player): Game {
  let game = newGame(table, seed, 'Bot');
  while (!isOver(game)) {
    if (game.choice) {
      game = play(game, table, choose(0)) ?? play(game, table, choose(1))!;
      continue;
    }
    for (const move of player(game, table)) game = play(game, table, move) ?? game;
    game = play(game, table, wait())!;
  }
  return game;
}

const average = (values: number[]) =>
  Math.round((values.reduce((sum, value) => sum + value, 0) / values.length) * 10) / 10;

for (const valley of VALLEYS) {
  const { species } = JSON.parse(await readFile(`public/data/rewild/${valley.id}.json`, 'utf8')) as Wildlife;
  const table = { valley, cast: species };
  for (const [name, player] of Object.entries({ rusher, patient, keeper })) {
    const games = Array.from({ length: RUNS }, (_item, seed) => run(table, seed, player));
    const legacies = games.map((game) => legacyOf(game, table));
    const figure = (pick: (legacy: (typeof legacies)[number]) => number) => average(legacies.map(pick));
    const half = average(games.map((game) => livingIn(game.history[25]!)));
    console.log(
      `${valley.id} ${name}: ${half} living at 25, ${figure(({ living }) => living)} at 50, ${figure(({ lasting }) => lasting)} at 100, of ${species.length}; score ${figure(({ score }) => score)}; ${average(games.map(({ money }) => money))} unspent`,
    );
    if (process.argv[2] === 'verbose') {
      species.forEach((entry, place) => {
        const when = (year: number) => average(games.map((game) => game.history[year]!.numbers[place]! * 100));
        const last = average(legacies.map(({ alone }) => alone.at(-1)!.numbers[place]! * 100));
        console.log(`   ${entry.english}: ${when(15)} ${when(30)} ${when(50)} → ${last}`);
      });
      const land = legacies[0]!.alone.at(-1)!.land;
      console.log('   land', games[0]!.now.land, land);
    }
  }
}
