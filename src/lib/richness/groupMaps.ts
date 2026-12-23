/**
 * The baked richness maps: which file holds a species group's hexes, and how to read them. `scripts/richness/bake.py`
 * writes the files; the two describe one format.
 */
import { getBaseCellNumber, latLngToCell } from 'h3-js';

const DATA_PATH = '/richness';
/** The format `bake.py` writes; a newer one needs a newer page. */
const FORMAT = 2;
/** From this resolution up, each file holds one of the globe's base cells. */
const FIRST_TILED_LEVEL = 4;
const WHOLE_WORLD_TILE = 0;
/** Places looked at along each side of the view to find its base cells, which are over 1,000 km wide. */
const SAMPLES = 16;
const RECORD_STEPS = 13;
const COVERAGE_STEPS = 200;
const WORD_BYTES = 4;
const DIRECTORY_WORDS = 2;

/** An H3 resolution with baked maps. */
export type HexLevel = 2 | 3 | 4 | 5;

/** Which files the bake wrote. */
export interface GroupIndex {
  format: number;
  /** The folder the files are in. */
  version: string;
  /** The date of GBIF's snapshot. */
  snapshot: string;
  /** The main groups, held together in one file a tile, by name: each one's place in the table. */
  main: Record<string, number>;
  /** For each hex size and tile, the first group in each file. */
  files: Record<HexLevel, Record<string, number[]>>;
}

/** Every group, as columns: a group is its place in them. */
export interface GroupTable {
  ranks: string[];
  names: string[];
  rankOf: number[];
  /** The smallest group around each one, -1 for all life. */
  parents: number[];
  species: number[];
  /** The richness each group's colours are fitted to, for hexes 120 km wide. */
  peaks: number[];
}

/** A rectangle in degrees. `east` is below `west` across the antimeridian. */
export interface GeoBox {
  west: number;
  south: number;
  east: number;
  north: number;
}

/** How firm an estimate is: too few records to give one, one that reads very low, one that reads low, and firm. */
export const FIRMNESS = { none: 0, thin: 1, low: 2, firm: 3 } as const;

/** A group's hexes in one tile, a column for each number. */
export interface TileHexes {
  /** Places within the tile, rising (see hexPlaces.ts). */
  places: Uint32Array;
  /** Estimated species; 0 where there is no estimate. */
  richness: Uint16Array;
  found: Uint16Array;
  records: Float32Array;
  /** Share of records from species already found, 0 to 1; -1 where it can't be told. */
  coverage: Float32Array;
  /** One of `FIRMNESS`. */
  firmness: Uint8Array;
}

async function readJson<Shape>(path: string): Promise<Shape> {
  const response = await fetch(path);
  if (!response.ok) throw new Error(`Richness data: ${path} answered ${response.status}`);
  return response.json() as Promise<Shape>;
}

/**
 * Loads the list of files.
 * @throws Error when there is none, or it is in a format this page can't read.
 */
export async function loadIndex(): Promise<GroupIndex> {
  const index = await readJson<GroupIndex>(`${DATA_PATH}/index.json`);
  if (index.format !== FORMAT) throw new Error(`Richness data: format ${index.format} is not supported`);
  return index;
}

/** Loads the list of groups. */
export function loadTable({ version }: GroupIndex): Promise<GroupTable> {
  return readJson<GroupTable>(`${DATA_PATH}/${version}/groups.json`);
}

/** Loads the list of files and the list of groups. */
export async function loadGroups(): Promise<{ index: GroupIndex; table: GroupTable }> {
  const index = await loadIndex();
  return { index, table: await loadTable(index) };
}

/** The tiles a view touches at a hex size, whether or not they have data. */
export function tilesIn({ west, south, east, north }: GeoBox, level: HexLevel): number[] {
  if (level < FIRST_TILED_LEVEL) return [WHOLE_WORLD_TILE];
  const width = east < west ? east - west + 360 : east - west;
  const tiles = new Set<number>();
  for (let row = 0; row <= SAMPLES; row++) {
    for (let column = 0; column <= SAMPLES; column++) {
      const lat = south + ((north - south) * row) / SAMPLES;
      tiles.add(getBaseCellNumber(latLngToCell(lat, west + (width * column) / SAMPLES, 0)));
    }
  }
  return [...tiles].sort((left, right) => left - right);
}

/** The tile that holds a cell, by the cell's base cell. */
export function tileOf(baseCell: number, level: HexLevel): number {
  return level < FIRST_TILED_LEVEL ? WHOLE_WORLD_TILE : baseCell;
}

/** How many places come before a tile's. */
export function tileStart(tile: number, level: HexLevel): number {
  return tile * 7 ** level;
}

/** The file that would hold a group's hexes in a tile, or undefined when the tile has none. */
export function fileOf(
  { version, files }: GroupIndex,
  level: HexLevel,
  tile: number,
  group: number,
): string | undefined {
  const number = files[level][tile]?.findLastIndex((first) => first <= group) ?? -1;
  return number < 0 ? undefined : `${DATA_PATH}/${version}/${level}/${tile}-${number}.bin`;
}

/** The file with the main groups' hexes in a tile, or undefined when the tile has none. */
export function mainFileOf({ version, files }: GroupIndex, level: HexLevel, tile: number): string | undefined {
  return files[level][tile] && `${DATA_PATH}/${version}/${level}/${tile}-main.bin`;
}

/** Finds a group's compressed hexes in a file: a count, then each group and its length, then the blocks in order. */
function blockOf(file: ArrayBuffer, group: number): Uint8Array<ArrayBuffer> | undefined {
  const words = new DataView(file);
  const count = words.getUint32(0, true);
  let start = (1 + count * DIRECTORY_WORDS) * WORD_BYTES;
  for (let entry = 0; entry < count; entry++) {
    const at = (1 + entry * DIRECTORY_WORDS) * WORD_BYTES;
    const length = words.getUint32(at + WORD_BYTES, true);
    if (words.getUint32(at, true) === group) return new Uint8Array(file, start, length);
    start += length;
  }
  return undefined;
}

/** Turns steps between places into places. */
function addUp(steps: Uint16Array): Uint32Array {
  let place = 0;
  return Uint32Array.from(steps, (step) => (place += step));
}

/**
 * Reads a group's hexes from a file.
 * @returns Undefined when the group isn't in it.
 */
export async function readHexes(file: ArrayBuffer, group: number): Promise<TileHexes | undefined> {
  const block = blockOf(file, group);
  if (!block) return undefined;
  const inflated = new Blob([block]).stream().pipeThrough(new DecompressionStream('deflate'));
  const bytes = await new Response(inflated).arrayBuffer();
  const [count = 0] = new Uint32Array(bytes, 0, 1);
  // Three columns of two bytes, then three of one.
  const wide = (column: number) => new Uint16Array(bytes, WORD_BYTES + column * 2 * count, count);
  const narrow = (column: number) => new Uint8Array(bytes, WORD_BYTES + (6 + column) * count, count);
  return {
    places: addUp(wide(0)),
    richness: wide(1),
    found: wide(2),
    records: Float32Array.from(narrow(0), (code) => Math.exp(code / RECORD_STEPS)),
    coverage: Float32Array.from(narrow(1), (code) => (code ? (code - 1) / COVERAGE_STEPS : -1)),
    firmness: narrow(2),
  };
}
