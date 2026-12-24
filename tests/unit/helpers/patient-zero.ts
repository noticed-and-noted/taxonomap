/** Patient Zero's real baked world, a quick player to run games with, and a canvas that notes what is drawn. */
import { readFileSync } from 'node:fs';
import { LAST_TURN } from '~/lib/patient-zero/calendar';
import { decide, newGame, playTurn, tableFor } from '~/lib/patient-zero/game';
import { crates, shipsInPort } from '~/lib/patient-zero/ships';
import { evolve, nextIn, TRAIT_LINES } from '~/lib/patient-zero/traits';
import type { Game, InvaderId, Table } from '~/lib/patient-zero/types';
import { unpackWorld, type PackedWorld } from '~/lib/patient-zero/world';

/** The baked file, as the browser gets it. */
export const bakedWorld = (): PackedWorld =>
  JSON.parse(readFileSync('public/data/patient-zero/world.json', 'utf8')) as PackedWorld;

export const WORLD = unpackWorld(bakedWorld());

/** The table an invader is played on. */
export const tableOf = (id: InvaderId = 'rat'): Table => tableFor(WORLD, id);

/** A game that has just begun, with anything about it changed. */
export const gameOn = (table: Table, changes: Partial<Game> = {}): Game => ({
  ...newGame(table, table.invader.starts[0]!, 7),
  ...changes,
});

/** The number of the place a port is in. */
export const placeOf = (port: string): number => WORLD.ports.find(({ id }) => id === port)!.place;

/** The numbers of a country's places. */
export const placesIn = (country: string): number[] =>
  WORLD.places.flatMap((place, index) => (place.country === country ? [index] : []));

/** A population that fills these places and no others. */
export function filling(places: readonly number[], crowd = 1): number[] {
  const full = new Set(places);
  return WORLD.places.map((_place, index) => (full.has(index) ? crowd : 0));
}

/** Plays up to `turns` turns as somebody would who boards the likeliest ships and evolves whatever they can. */
export function playOut(table: Table, seed: number, turns = LAST_TURN): Game[] {
  const states = [gameOn(table, { seed })];
  while (!states.at(-1)!.ending && states.length <= turns) {
    let game = states.at(-1)!;
    if (game.event) game = decide(game, table, (seed % 2) as 0 | 1);
    for (const line of TRAIT_LINES) game = evolve(game, nextIn(line, game.traits)?.id ?? line.traits[0]!.id);
    const aboard = shipsInPort(game, table).slice(0, crates(game));
    states.push(playTurn(game, table, { aboard: aboard.map(({ id }) => id), isLow: false }));
  }
  return states;
}

/** A stand-in for a canvas's context: every call is noted by name, with the styles set when it was made. */
export function notingContext(textWidth: (text: string) => number = (text) => text.length * 10) {
  const calls: { name: string; values: unknown[]; fill: unknown; stroke: unknown }[] = [];
  const styles: Record<string, unknown> = {};
  const context = new Proxy(styles, {
    get(_target, name: string) {
      if (name === 'measureText') return (text: string) => ({ width: textWidth(text) });
      if (name === 'getImageData') {
        return (_left: number, _top: number, width: number, height: number) => ({
          ...{ width, height, data: new Uint8ClampedArray(width * height * 4) },
        });
      }
      if (name in styles) return styles[name];
      return (...values: unknown[]) =>
        void calls.push({ name, values, fill: styles['fillStyle'], stroke: styles['strokeStyle'] });
    },
    set(_target, name: string, value) {
      styles[name] = value;
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
  return { context, calls, named: (name: string) => calls.filter((call) => call.name === name) };
}
