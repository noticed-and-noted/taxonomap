/** Loads and unpacks the baked board and wildlife (public/data/long-way, written by scripts/long-way.ts). */
import type { JourneyId, Species, Weather, Wildlife, World } from './types';

/** The weather grid: a value every so many degrees, from the south-west. */
const WEATHER_STEP = 5;
const COLUMNS = 360 / WEATHER_STEP;
const ROWS = 180 / WEATHER_STEP;
/** Winds are stored in half metres a second. */
const WIND_SCALE = 2;
const COAST_SCALE = 10;
const RADIX = 36;

/** The board as baked. */
export interface PackedWorld {
  land: string;
  effort: string;
  ice: string;
  wind: { east: string; north: string };
  celsius: string;
  coast: number[][];
  names: string[];
  nameOf: number[];
}

/** One journey's species as baked. */
export interface PackedWildlife {
  kin: string;
  species: (Omit<Species, 'months' | 'ease'> & { ease?: number; cells: string })[];
}

/** Cells and their months, from the baked string of steps. */
export function unpackCells(packed: string): Map<number, number> {
  let cell = 0;
  return new Map(
    packed
      .split(' ')
      .filter(Boolean)
      .map((pair): [number, number] => {
        const [step, months] = pair.split('.') as [string, string];
        cell += parseInt(step, RADIX);
        return [cell, parseInt(months, RADIX)];
      }),
  );
}

const digits = (packed: string) => Uint8Array.from(packed, Number);

const signedBytes = (packed: string) => Int8Array.from(atob(packed), (character) => character.charCodeAt(0));

/** Reads a month's value at a place, blending the four nearest points of the grid. */
function readerOf(values: Int8Array, scale: number) {
  const at = (month: number, row: number, column: number) => {
    const safeRow = Math.max(0, Math.min(ROWS - 1, row));
    return values[((month - 1) * ROWS + safeRow) * COLUMNS + ((column + COLUMNS) % COLUMNS)]! / scale;
  };
  return (month: number, lng: number, lat: number): number => {
    const [across, up] = [(lng + 180) / WEATHER_STEP - 0.5, (lat + 90) / WEATHER_STEP - 0.5];
    const [column, row] = [Math.floor(across), Math.floor(up)];
    const [right, top] = [across - column, up - row];
    const lower = at(month, row, column) * (1 - right) + at(month, row, column + 1) * right;
    const upper = at(month, row + 1, column) * (1 - right) + at(month, row + 1, column + 1) * right;
    return lower * (1 - top) + upper * top;
  };
}

/** A coast line's longitudes and latitudes, from steps in tenths of a degree. */
function unpackLine(steps: readonly number[]): [number, number][] {
  let [lng, lat] = [0, 0];
  return Array.from({ length: steps.length / 2 }, (_item, index) => {
    lng += steps[index * 2]!;
    lat += steps[index * 2 + 1]!;
    return [lng / COAST_SCALE, lat / COAST_SCALE];
  });
}

/** The board, ready to play on. */
export function unpackWorld(packed: PackedWorld): World {
  const east = readerOf(signedBytes(packed.wind.east), WIND_SCALE);
  const north = readerOf(signedBytes(packed.wind.north), WIND_SCALE);
  const celsius = readerOf(signedBytes(packed.celsius), 1);
  return {
    land: digits(packed.land),
    effort: digits(packed.effort),
    ice: unpackCells(packed.ice),
    coast: packed.coast.map(unpackLine),
    climate: (month, lng, lat): Weather => ({
      east: east(month, lng, lat),
      north: north(month, lng, lat),
      celsius: celsius(month, lng, lat),
    }),
    name: (cell) => packed.names[packed.nameOf[cell]!] || 'nowhere with a name',
  };
}

/** One journey's species, ready to meet. */
export function unpackWildlife(packed: PackedWildlife): Wildlife {
  return {
    kin: unpackCells(packed.kin),
    species: packed.species.map(({ cells, ease = 0, ...species }) => ({
      ...species,
      ease,
      months: unpackCells(cells),
    })),
  };
}

const loads = new Map<string, Promise<unknown>>();

/** A baked file, fetched once; a failed load can be tried again. */
function load<Packed>(name: string): Promise<Packed> {
  const pending =
    loads.get(name) ??
    fetch(`/data/long-way/${name}.json`)
      .then((response) => {
        if (!response.ok) throw new Error(`The Long Way's ${name} data didn't load (${response.status})`);
        return response.json() as Promise<Packed>;
      })
      .catch((error: unknown) => {
        loads.delete(name);
        throw error;
      });
  loads.set(name, pending);
  return pending as Promise<Packed>;
}

/** Fetches the board. */
export const loadWorld = async (): Promise<World> => unpackWorld(await load<PackedWorld>('world'));

/** Fetches one journey's species. */
export const loadWildlife = async (journey: JourneyId): Promise<Wildlife> =>
  unpackWildlife(await load<PackedWildlife>(journey));
