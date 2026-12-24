/** The world the game is played on, unpacked from the baked file: where the land is, its climate and who owns it. */
import { cellAt, grid } from '~/lib/long-way/grid';
import { toVector } from '~/lib/long-way/vectors';
import { PORTS } from './ports';
import type { Continent, InvaderId, Place, World } from './types';

/** The world as baked by `pnpm patient-zero`. */
export interface PackedWorld {
  /** One digit for each cell of the globe, 0 all sea to 9 all land. */
  land: string;
  /** Cells that can be lived in; the lists below are in the same order. */
  cells: number[];
  /** Coldest month, warmest month and rain, one after another. */
  climate: number[];
  /** "code|CONTINENT" for each country, or part of one. */
  countries: string[];
  countryOf: number[];
  names: string[];
  nameOf: number[];
  /** Lines as steps in tenths of a degree. */
  coast: number[][];
  /** For each invader, "cell.turn" pairs. */
  records: Record<InvaderId, string>;
}

const COAST_SCALE = 10;
const CLIMATE_VALUES = 3;
const WORLD_URL = '/data/patient-zero/world.json';

/** A coast line's longitudes and latitudes. */
function unpackLine(steps: readonly number[]): [number, number][] {
  let [lng, lat] = [0, 0];
  return Array.from({ length: steps.length / 2 }, (_item, index) => {
    lng += steps[index * 2]!;
    lat += steps[index * 2 + 1]!;
    return [lng / COAST_SCALE, lat / COAST_SCALE];
  });
}

function unpackPlaces(packed: PackedWorld, placeAt: ReadonlyMap<number, number>): Place[] {
  return packed.cells.map((cell, index) => {
    const [coldest, warmest, rain] = packed.climate.slice(index * CLIMATE_VALUES) as [number, number, number];
    const [country, continent] = packed.countries[packed.countryOf[index]!]!.split('|') as [string, Continent];
    const neighbours = grid()[cell]!.neighbours.flatMap((next) => placeAt.get(next) ?? []);
    const name = packed.names[packed.nameOf[index]!]!;
    return { cell, coldest, warmest, rain, country, continent, name, neighbours };
  });
}

/** When the real one was first recorded in each place. */
function unpackRecords(pairs: string, placeAt: ReadonlyMap<number, number>): Int8Array {
  const turns = new Int8Array(placeAt.size).fill(-1);
  for (const pair of pairs.split(' ').filter(Boolean)) {
    const [cell, turn] = pair.split('.').map(Number) as [number, number];
    turns[placeAt.get(cell)!] = turn;
  }
  return turns;
}

/** The world, ready to play on. */
export function unpackWorld(packed: PackedWorld): World {
  const placeAt = new Map(packed.cells.map((cell, index) => [cell, index]));
  const records = Object.entries(packed.records).map(([id, pairs]) => [id, unpackRecords(pairs, placeAt)]);
  return {
    places: unpackPlaces(packed, placeAt),
    land: Uint8Array.from(packed.land, Number),
    ports: PORTS.map((port) => ({ ...port, place: placeAt.get(cellAt(toVector(port.lng, port.lat)).index)! })),
    coast: packed.coast.map(unpackLine),
    records: Object.fromEntries(records) as World['records'],
  };
}

let loaded: Promise<World> | undefined;

/** Fetches the world once; a failed load can be tried again. */
export function loadWorld(): Promise<World> {
  loaded ??= fetch(WORLD_URL)
    .then(async (response) => {
      if (!response.ok) throw new Error(`Patient Zero's world didn't load (${response.status})`);
      return unpackWorld((await response.json()) as PackedWorld);
    })
    .catch((error: unknown) => {
      loaded = undefined;
      throw error;
    });
  return loaded;
}
