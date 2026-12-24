/** Rewild's real baked data, a small made-up valley to test the rules on, and a canvas that notes what is drawn. */
import { readFileSync } from 'node:fs';
import type { ValleyColours } from '~/lib/rewild/colours';
import { choose, isOver, newGame, play, release, wait, type Game, type Table } from '~/lib/rewild/game';
import type { Species, ValleyId, Wildlife } from '~/lib/rewild/types';
import { valleyOf } from '~/lib/rewild/valleys';
import { readinessOf } from '~/lib/rewild/words';

/** A baked file, as the browser would get it. */
export const baked = (id: ValleyId): string => readFileSync(`public/data/rewild/${id}.json`, 'utf8');

/** A valley's species and shapes as they ship. */
export const wildlifeOf = (id: ValleyId): Wildlife => JSON.parse(baked(id)) as Wildlife;

/** A valley with the species it ships with. */
export const realTable = (id: ValleyId): Table => ({ valley: valleyOf(id), cast: wildlifeOf(id).species });

/** A species that needs nothing and eats nothing, with anything about it changed. */
export const madeUp = (changes: Partial<Species> = {}): Species => ({
  key: 1,
  scientific: 'Testus testus',
  english: 'Test grass',
  kind: 'grass',
  gait: 'rooted',
  note: 'Made up.',
  eats: [],
  helps: [],
  needs: {},
  gives: {},
  backing: [],
  records: 1,
  lastYear: 2026,
  height: 0.2,
  ...changes,
});

/** Grass, a rabbit that eats it and a fox that eats the rabbit. */
export const FOOD_CHAIN: readonly Species[] = [
  madeUp(),
  madeUp({ english: 'Rabbit', scientific: 'Rabbitus', kind: 'small', gait: 'hops', eats: [0], backing: ['species'] }),
  madeUp({ english: 'Red fox', scientific: 'Foxus', kind: 'hunter', gait: 'walks', eats: [1], backing: ['species'] }),
];

/** Glen Affric with a cast of our own. */
export const plainTable = (cast: readonly Species[] = FOOD_CHAIN): Table => ({ valley: valleyOf('glen'), cast });

/** Brings back whatever is ready, takes the first choice it can pay for, and lets the years pass to the end. */
export function playToTheEnd(table: Table, seed: number): Game {
  let game = newGame(table, seed, 'Ada');
  while (!isOver(game)) {
    if (game.choice) {
      game = play(game, table, choose(0)) ?? play(game, table, choose(1))!;
      continue;
    }
    const { now } = game;
    const ready = table.cast.findIndex(
      (species, place) => now.numbers[place] === 0 && readinessOf(species, now).isReady,
    );
    game = play(ready < 0 ? game : (play(game, table, release(ready)) ?? game), table, wait())!;
  }
  return game;
}

/** Each colour named after what it is for, so a drawing can be read back. */
export const NAMED_COLOURS = new Proxy({}, { get: (_target, name) => String(name) }) as ValleyColours;

/** A stand-in for a canvas's context: every call is noted by name, with the fill set when it was made. */
export function notingContext(textWidth: (text: string) => number = (text) => text.length * 10) {
  const calls: { name: string; values: unknown[]; fill: unknown; font: unknown }[] = [];
  const styles: Record<string, unknown> = {};
  const context = new Proxy(styles, {
    get(_target, name: string) {
      if (name === 'measureText') return (text: string) => ({ width: textWidth(text) });
      return (...values: unknown[]) =>
        void calls.push({ name, values, fill: styles['fillStyle'], font: styles['font'] });
    },
    set(_target, name: string, value) {
      styles[name] = value;
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
  return { context, calls, named: (name: string) => calls.filter((call) => call.name === name) };
}
