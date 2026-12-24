/**
 * Prepare Year Zero's files: `pnpm year-zero [id …]` (every species without ids).
 *
 * For each species in src/lib/year-zero/puzzles.ts it finds the year each hexagon was first recorded, from GBIF's
 * density tiles, and writes public/data/year-zero/{id}.json. It also prints the check that the spread is real: of the
 * hexagons still to be reached at three points along the way, the share that already had plenty of records of the
 * species' class, so people were looking there and it hadn't come yet. A resident such as the blue tit scores about
 * 47% in Britain. Tiles are kept in .cache/year-zero, so a run that stops can carry on.
 */
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import pLimit from 'p-limit';
import { boundsTiles, firstYears } from '~/lib/analyse/spread';
import { hexTileUrl, http, type NameUsage, type TileFilter } from '~/lib/gbif/server';
import { decodeHexes, HEX_PER_TILE, tilePosition, type Hex, type LngLat } from '~/lib/map/occGrid';
import { TILE_UNITS } from '~/lib/year-zero/cells';
import { LAST_YEAR, PUZZLES, type SpreadPuzzle } from '~/lib/year-zero/puzzles';

const OUTPUT_FOLDER = 'public/data/year-zero';
const TILE_FOLDER = '.cache/year-zero';
const CONCURRENCY = 12;
const ATTEMPTS = 6;
const RETRY_MS = 1500;
/** Records of its class that show people were already looking in a hexagon. */
const WELL_RECORDED = 50;
/** The points along the spread, as shares of its hexagons reached, where the check looks. */
const CHECKPOINTS = [0.25, 0.5, 0.75];

type Counts = Map<string, number>;

const limit = pLimit(CONCURRENCY);

/** Fetches a tile, trying again when GBIF is busy; an empty tile is no bytes. */
async function fetchTile(url: string, attempt = 1): Promise<Buffer> {
  const response = await fetch(url).catch(() => null);
  if (response?.ok) return Buffer.from(await response.arrayBuffer());
  if (response?.status === 404) return Buffer.alloc(0);
  if (attempt === ATTEMPTS) throw new Error(`GBIF tile failed (${response?.status ?? 'no answer'}): ${url}`);
  await new Promise((resolve) => setTimeout(resolve, RETRY_MS * attempt));
  return fetchTile(url, attempt + 1);
}

/** A tile's bytes, from the folder of kept tiles when it is there. */
async function tileBytes(url: string): Promise<ArrayBuffer> {
  const file = `${TILE_FOLDER}/${createHash('md5').update(url).digest('hex')}`;
  if (!existsSync(file)) await writeFile(file, await fetchTile(url));
  return Uint8Array.from(await readFile(file)).buffer;
}

/** A cell's centre in tile units from the world's corner, as the files hold it. */
function centreOf(hex: Hex, level: number): [number, number] {
  const corners = hex.geometry.coordinates[0]!.slice(0, -1).map((corner) => tilePosition(corner as LngLat, level));
  const mean = (axis: 'x' | 'y') => corners.reduce((sum, corner) => sum + corner[axis], 0) / corners.length;
  return [Math.round(mean('x') * TILE_UNITS), Math.round(mean('y') * TILE_UNITS)];
}

/** Every cell of the puzzle's place that holds records matching a filter, keyed by its centre. */
async function cellsIn({ box, level, country }: SpreadPuzzle, filter: TileFilter): Promise<Map<string, Hex>> {
  const [west, south, east, north] = box;
  const northWest = tilePosition([west, north], level);
  const southEast = tilePosition([east, south], level);
  const cells = new Map<string, Hex>();
  const readTile = async (tile: { x: number; y: number }) => {
    const url = hexTileUrl({ ...filter, country }, HEX_PER_TILE, level, tile);
    for (const hex of await decodeHexes(await tileBytes(url), tile, level, { withYears: true })) {
      const [across, down] = centreOf(hex, level);
      const [column, row] = [across / TILE_UNITS, down / TILE_UNITS];
      const isInside = column >= northWest.x && column <= southEast.x && row >= northWest.y && row <= southEast.y;
      if (hex.properties.home && isInside) cells.set(`${across},${down}`, hex);
    }
  };
  await Promise.all(boundsTiles(box, level).map((tile) => limit(() => readTile(tile))));
  return cells;
}

const totalsOf = (cells: Map<string, Hex>): Counts =>
  new Map([...cells].map(([centre, hex]) => [centre, hex.properties.total]));

/** Each cell's records in each year: from its own tile, or, where GBIF leaves years out, from a tile for each year. */
async function yearlyRecords(puzzle: SpreadPuzzle): Promise<Map<number, Counts>> {
  const years = Array.from({ length: LAST_YEAR - puzzle.from + 1 }, (_unused, index) => puzzle.from + index);
  const cells = await cellsIn(puzzle, { taxonKey: puzzle.key });
  const hasYears = [...cells.values()].some((hex) => Object.keys(hex.properties.years ?? {}).length > 0);
  const countsIn = async (year: number): Promise<Counts> => {
    if (!hasYears) return totalsOf(await cellsIn(puzzle, { taxonKey: puzzle.key, year: [year, year] }));
    return new Map([...cells].map(([centre, hex]) => [centre, hex.properties.years?.[year] ?? 0]));
  };
  return new Map(await Promise.all(years.map(async (year) => [year, await countsIn(year)] as const)));
}

/** The share of hexagons still to be reached that were already well recorded for the species' class. */
async function watchedShare(puzzle: SpreadPuzzle, found: Counts): Promise<number | null> {
  const { classKey } = await http().getJson<NameUsage & { classKey?: number }>(`/v1/species/${puzzle.key}`);
  if (!classKey) return null;
  const inOrder = [...found.values()].sort((left, right) => left - right);
  let [ahead, watched] = [0, 0];
  for (const checkpoint of CHECKPOINTS) {
    const year = inOrder[Math.floor(checkpoint * (inOrder.length - 1))]!;
    const group = totalsOf(await cellsIn(puzzle, { taxonKey: classKey, year: [1900, year] }));
    const unreached = [...found].filter(([, firstYear]) => firstYear > year);
    ahead += unreached.length;
    watched += unreached.filter(([centre]) => (group.get(centre) ?? 0) >= WELL_RECORDED).length;
  }
  return watched / ahead;
}

/** Cell centres under the year each was first recorded, as the game reads them. */
function packed(found: Counts, level: number): string {
  const years: Record<string, number[]> = {};
  for (const [centre, year] of found) (years[year] ??= []).push(...centre.split(',').map(Number));
  return `${JSON.stringify({ level, years })}\n`;
}

/** Prepares one species' file and prints its line for the README's table. */
async function prepare(puzzle: SpreadPuzzle): Promise<void> {
  const found = firstYears(new Map(), await yearlyRecords(puzzle), puzzle.from);
  await writeFile(`${OUTPUT_FOLDER}/${puzzle.id}.json`, packed(found, puzzle.level));
  const share = await watchedShare(puzzle, found);
  const reachedBy = (year: number) => [...found.values()].filter((firstYear) => firstYear <= year).length;
  const [first, last] = puzzle.stops;
  const check = share === null ? 'no class in GBIF' : `${Math.round(share * 100)}%`;
  const counts = [Math.min(...found.values()), reachedBy(first), reachedBy(last), found.size];
  console.log(`| ${puzzle.commonName} | ${puzzle.place} | ${counts.join(' | ')} | ${check} |`);
}

const wanted = process.argv.slice(2);
await mkdir(OUTPUT_FOLDER, { recursive: true });
await mkdir(TILE_FOLDER, { recursive: true });
for (const puzzle of PUZZLES) if (!wanted.length || wanted.includes(puzzle.id)) await prepare(puzzle);
