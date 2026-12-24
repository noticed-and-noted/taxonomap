/** The Long Way's real baked data, a plain world to test the rules on, and a canvas that notes what is drawn. */
import { readFileSync } from 'node:fs';
import { unpackWildlife, unpackWorld, type PackedWildlife, type PackedWorld } from '~/lib/long-way/data';
import { newGame, type Table } from '~/lib/long-way/game';
import { grid } from '~/lib/long-way/grid';
import { journeyOf } from '~/lib/long-way/journeys';
import type { Game, JourneyId, Species, Weather, World } from '~/lib/long-way/types';

/** A baked file, as the browser would get it. */
export const baked = (name: string): string => readFileSync(`public/data/long-way/${name}.json`, 'utf8');

/** A journey with the data it ships with. */
export function realTable(id: JourneyId): Table {
  return {
    journey: journeyOf(id),
    world: unpackWorld(JSON.parse(baked('world')) as PackedWorld),
    wildlife: unpackWildlife(JSON.parse(baked(id)) as PackedWildlife),
  };
}

const ALL_YEAR = 0b1111_1111_1111;

/** A world that is the same everywhere: open sea, well recorded, mild and still unless told otherwise. */
export function plainWorld({ land = 0, effort = 6, weather = {} as Partial<Weather> } = {}): World {
  return {
    land: new Uint8Array(grid().length).fill(land),
    effort: new Uint8Array(grid().length).fill(effort),
    ice: new Map(),
    coast: [],
    climate: () => ({ east: 0, north: 0, celsius: 15, ...weather }),
    name: () => 'the Test Sea',
  };
}

/** A species recorded in every cell in every month. */
export function everywhere(species: Partial<Species>): Species {
  return {
    key: 1,
    scientific: 'Testus testus',
    english: 'Test fish',
    role: 'food',
    value: 20,
    ease: 0.6,
    months: new Map(grid().map((cell) => [cell.index, ALL_YEAR])),
    ...species,
  };
}

/** A journey over a plain world with the species given. */
export function plainTable(id: JourneyId, species: Species[] = [], world = plainWorld()): Table {
  return { journey: journeyOf(id), world, wildlife: { kin: new Map(), species } };
}

/** A run that has just left its first stop, with anything about it changed. */
export const run = (table: Table, changes: Partial<Game> = {}): Game => ({
  ...newGame(table, 7, 'Pip', 'wings'),
  phase: 'roam',
  options: [],
  ...changes,
});

/** A stand-in for a canvas's context: every call is noted by name, with the styles set when it was made. */
export function notingContext(textWidth: (text: string) => number = (text) => text.length * 10) {
  const calls: { name: string; values: unknown[]; fill: unknown; stroke: unknown }[] = [];
  const styles: Record<string, unknown> = {};
  const context = new Proxy(styles, {
    get(_target, name: string) {
      if (name === 'measureText') return (text: string) => ({ width: textWidth(text) });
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
