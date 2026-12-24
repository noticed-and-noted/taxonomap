/**
 * Plays Patient Zero many times with simple players, to see how hard each species is:
 * `pnpm exec tsx scripts/patient-zero/simulate.ts [games] [species …]`. An idle player only ever ends the turn; an
 * eager one boards the likeliest ships and buys whatever is cheapest.
 */
import { readFileSync } from 'node:fs';
import { yearOf } from '~/lib/patient-zero/calendar';
import { perform } from '~/lib/patient-zero/acts';
import { decide, newGame, playTurn, tableFor } from '~/lib/patient-zero/game';
import { INVADERS } from '~/lib/patient-zero/invaders';
import { crates, shipsInPort } from '~/lib/patient-zero/ships';
import { evolve, nextIn, TRAIT_LINES } from '~/lib/patient-zero/traits';
import type { Game, Table, TraitId } from '~/lib/patient-zero/types';
import { unpackWorld, type PackedWorld } from '~/lib/patient-zero/world';

const DEFAULT_GAMES = 20;
const world = unpackWorld(JSON.parse(readFileSync('public/data/patient-zero/world.json', 'utf8')) as PackedWorld);

interface Player {
  traits(game: Game): TraitId | undefined;
  boards: boolean;
}

const cheapest = (game: Game) =>
  TRAIT_LINES.flatMap((line) => nextIn(line, game.traits) ?? []).toSorted((left, right) => left.cost - right.cost)[0]
    ?.id;

const PLAYERS: Record<string, Player> = {
  idle: { traits: () => undefined, boards: false },
  eager: { traits: cheapest, boards: true },
};

function shop(game: Game, player: Player): Game {
  const wanted = player.traits(game);
  if (!wanted && player.boards) return perform(perform(game, 'blend'), 'swarm');
  const next = wanted ? evolve(game, wanted) : game;
  return next === game ? game : shop(next, player);
}

function play(table: Table, player: Player, seed: number): Game {
  const { starts } = table.invader;
  let game = newGame(table, starts[seed % starts.length]!, seed);
  while (!game.ending) {
    if (game.event) game = decide(game, table, (seed % 2) as 0 | 1);
    game = shop(game, player);
    const aboard = player.boards ? shipsInPort(game, table).slice(0, crates(game)) : [];
    game = playTurn(game, table, { aboard: aboard.map(({ id }) => id), isLow: false });
  }
  return game;
}

const average = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;
const percent = (share: number) => `${Math.round(share * 100)}%`.padStart(4);
const [count = DEFAULT_GAMES, ...only] = process.argv.slice(2);
for (const invader of INVADERS.filter(({ id }) => only.length === 0 || only.includes(id))) {
  const table = tableFor(world, invader.id);
  for (const [name, player] of Object.entries(PLAYERS)) {
    const games = Array.from({ length: Number(count) }, (_item, seed) => play(table, player, seed));
    const ended = (kind: Game['ending']) => games.filter(({ ending }) => ending === kind);
    const wins = ended('planet');
    const shares = [8, 16, 24, 32, 41].map((turn) =>
      percent(average(games.map((game) => game.shares[turn] ?? game.shares.at(-1)!))),
    );
    const peak = percent(average(games.map((game) => Math.max(...game.shares))));
    console.log(
      ...[invader.id.padEnd(9), name.padEnd(8), 'won', percent(wins.length / games.length)],
      ...[
        'peak',
        peak,
        'wiped',
        percent(ended('wiped').length / games.length),
        'year',
        wins.length ? Math.round(average(wins.map(({ turn }) => yearOf(turn)))) : '    ',
      ],
      ...[
        'share at 1924/48/72/96/2023',
        shares.join(' '),
        'traits',
        Math.round(average(games.map((game) => game.traits.length))),
      ],
      ...[
        'alarm',
        Math.round(average(games.map((game) => game.alarm))),
        'fallen',
        Math.round(average(games.map((game) => game.countries.length))),
      ],
      ...[average(games.map((game) => game.continents.length)).toFixed(1)],
    );
  }
}
