/**
 * Bakes the world Patient Zero is played on: `pnpm patient-zero <long-way-world.json> <rain.json>` (see
 * src/lib/patient-zero/README.md). It asks GBIF for about 3,000 small answers, a few at a time, and keeps them in
 * .cache/patient-zero, so it can be stopped and run again.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { cellAt, grid, type Cell } from '~/lib/long-way/grid';
import { between, toLngLat, toVector } from '~/lib/long-way/vectors';
import { FIRST_YEAR, LAST_TURN, YEARS_PER_TURN } from '~/lib/patient-zero/calendar';
import { INVADERS } from '~/lib/patient-zero/invaders';
import { PORTS } from '~/lib/patient-zero/ports';
import type { PackedWorld } from '~/lib/patient-zero/world';
import { recordedUpTo, whereabouts, type Whereabouts } from './patient-zero/gbif';

const OUTPUT = 'public/data/patient-zero/world.json';
const MONTHS = 12;
/** The Long Way's land digits run from 0 (all sea) to 9 (all land); a cell with this much land can be lived in. */
const LEAST_LAND = 3;
const WEATHER_STEP = 5;
const RAIN_STEP = 1.5;
/** Fewer records than this in a cell could be a stray, or a mistake. */
const LEAST_RECORDS = 3;

interface LongWayWorld {
  land: string;
  celsius: string;
  coast: number[][];
  names: string[];
  nameOf: number[];
}

const portAt = new Map(PORTS.map((port) => [cellAt(toVector(port.lng, port.lat)).index, port]));

/** The country a cell is in: at its middle or, where that is at sea, part of the way to a corner. */
async function placeOf(cell: Cell): Promise<Whereabouts | null> {
  const port = portAt.get(cell.index);
  if (port) {
    const near = await whereabouts(port.lng, port.lat);
    const continent = near?.continent ?? (await landNear(cell))?.continent;
    if (!continent) throw new Error(`No continent for ${port.name}`);
    return { country: port.country, continent };
  }
  return (await whereabouts(cell.lng, cell.lat)) ?? landNear(cell);
}

async function landNear(cell: Cell): Promise<Whereabouts | null> {
  for (const share of [0.35, 0.7]) {
    for (const corner of cell.corners) {
      const [lng, lat] = toLngLat(between(cell.centre, corner, share));
      const found = await whereabouts(lng, lat);
      if (found) return found;
    }
  }
  return null;
}

/** The mean temperature of a cell's coldest and warmest months. */
function extremes(celsius: Int8Array, { lng, lat }: Cell): [number, number] {
  const [rows, columns] = [180 / WEATHER_STEP, 360 / WEATHER_STEP];
  const row = Math.min(rows - 1, Math.floor((lat + 90) / WEATHER_STEP));
  const column = Math.floor((lng + 180) / WEATHER_STEP) % columns;
  const months = Array.from({ length: MONTHS }, (_item, month) => celsius[(month * rows + row) * columns + column]!);
  return [Math.min(...months), Math.max(...months)];
}

const rainAt = (rain: number[][], { lng, lat }: Cell) =>
  rain[Math.round((lng + 360) / RAIN_STEP) % (360 / RAIN_STEP)]![Math.round((lat + 90) / RAIN_STEP)]!;

/** The turn by which the real animal or plant had been recorded in each cell, as "cell.turn" pairs. */
async function recordsOf(taxonKey: number, isLand: ReadonlySet<number>): Promise<string> {
  const turns = Array.from({ length: LAST_TURN + 1 }, (_item, turn) => turn);
  const places = await Promise.all(turns.map((turn) => recordedUpTo(taxonKey, FIRST_YEAR + turn * YEARS_PER_TURN)));
  const first = new Map<number, number>();
  for (const turn of turns) {
    const totals = new Map<number, number>();
    for (const { lng, lat, total } of places[turn]!) {
      const { index } = cellAt(toVector(lng, lat));
      totals.set(index, (totals.get(index) ?? 0) + total);
    }
    for (const [cell, total] of totals) {
      if (total >= LEAST_RECORDS && isLand.has(cell) && !first.has(cell)) first.set(cell, turn);
    }
  }
  return [...first].map(([cell, turn]) => `${cell}.${turn}`).join(' ');
}

/** Gives each different text a number, for a list of numbers that says the same. */
function indexed(texts: readonly string[]): { list: string[]; numbers: number[] } {
  const list = [...new Set(texts)];
  const places = new Map(list.map((text, index) => [text, index]));
  return { list, numbers: texts.map((text) => places.get(text)!) };
}

/** Everything about the board: its land and climate, who owns it, and where each invader really is. */
async function bakeWorld(board: LongWayWorld, rain: number[][]): Promise<PackedWorld> {
  const celsius = new Int8Array(Buffer.from(board.celsius, 'base64'));
  const candidates = grid().filter(({ index }) => Number(board.land[index]) >= LEAST_LAND || portAt.has(index));
  const places = await Promise.all(candidates.map(placeOf));
  const land = candidates.flatMap((cell, index) => (places[index] ? [{ cell, place: places[index] }] : []));
  const isLand = new Set(land.map(({ cell }) => cell.index));
  const names = indexed(
    land.map(({ cell }) => portAt.get(cell.index)?.name ?? board.names[board.nameOf[cell.index]!]!),
  );
  const countries = indexed(land.map(({ place }) => `${place.country}|${place.continent}`));
  const records = await Promise.all(
    INVADERS.map(async ({ id, taxonKey }) => [id, await recordsOf(taxonKey, isLand)] as const),
  );
  return {
    land: board.land,
    cells: land.map(({ cell }) => cell.index),
    climate: land.flatMap(({ cell }) => [...extremes(celsius, cell), Math.round(rainAt(rain, cell))]),
    countries: countries.list,
    countryOf: countries.numbers,
    names: names.list,
    nameOf: names.numbers,
    coast: board.coast,
    records: Object.fromEntries(records) as PackedWorld['records'],
  };
}

const [boardFile, rainFile] = process.argv.slice(2) as [string, string];
const read = async (file: string) => JSON.parse(await readFile(file, 'utf8')) as unknown;
const world = await bakeWorld((await read(boardFile)) as LongWayWorld, (await read(rainFile)) as number[][]);
await mkdir('public/data/patient-zero', { recursive: true });
await writeFile(OUTPUT, JSON.stringify(world));
console.log(`${world.cells.length} cells, ${world.countries.length} countries`);
for (const [id, cells] of Object.entries(world.records)) console.log(id, cells.split(' ').length, 'cells');
