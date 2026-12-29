/**
 * The baked dot tiles: one dot for every place with a record in the world, and the same again for each group of life, of
 * its records alone. `scripts/dots/pack.py` writes the files; the two describe one format. Tiles near each other share a file, which holds those of one zoom under one coarser tile, as
 * coarse as keeps the file small. MapLibre asks for tiles at `dots://` URLs, which `answerDotTile` answers from
 * the files, so that a tile with no dots asks for nothing.
 */
import type { RequestParameters } from 'maplibre-gl';

/** The protocol of the dots' tile URLs, to register with MapLibre's `addProtocol` beside `answerDotTile`. */
export const DOT_PROTOCOL = 'dots';
/** The dots of every record; the other sets are the groups', by the names `scripts/dots/places.py` gives them. */
export const EVERY_DOT = 'all';
/** The tiles' URLs for a set of dots. */
export const dotTilesUrl = (dotSet: string): string => `${DOT_PROTOCOL}://${dotSet}/{z}/{x}/{y}`;
/** The finest tiles, where every place is a dot of its own; on coarser ones, close places share one. */
export const FINEST_DOT_ZOOM = 12;

/** Where the dots are served: storage of their own, as the app's site has no room for them. A local build has its own copy. */
const BASE = import.meta.env.PUBLIC_DOTS_BASE || '/dots';
/** The format `pack.py` writes; a newer one needs a newer page. */
const FORMAT = 2;
/** A file starts with how many tiles it holds, then each one's place in its square and its length, in 32-bit numbers. */
const COUNT_BYTES = 4;
const ENTRY_NUMBERS = 2;
/** Files kept in memory: a few screens' worth. */
const MOST_FILES = 256;

/** What a set of dots holds, and which files the bake wrote for it. */
interface SetIndex {
  places: number;
  records: number;
  /** For each zoom, the tiles that have a file, as `x-y`, by those tiles' own zoom. */
  files: Record<string, Record<string, string[]>>;
}

/** The index of the dots of every record, which names the groups' folders too. */
interface MainIndex extends SetIndex {
  format: number;
  /** The folder the files are in. */
  version: string;
  /** The date of GBIF's snapshot. */
  snapshot: string;
  /** Each group's folder; none in a bake without them. */
  groups?: Record<string, string>;
  /** The file of the places nearer the poles than tiles go. */
  poles?: string;
}

/** A place nearer a pole than tiles go. */
export type PolarDot = readonly [lng: number, lat: number, records: number];

/** What a set of dots holds. */
export interface DotTotals {
  places: number;
  records: number;
  snapshot: string;
  /** Its share of all the records, which sets what its colours stand for. */
  share: number;
  /** Its places near the poles, the busiest last. */
  poles: readonly PolarDot[];
}

interface OpenSet {
  folder: string;
  /** The files there are, as `zoom/over/x-y`. */
  files: Set<string>;
}

type Tile = readonly [zoom: number, column: number, row: number];

/** The file a tile is in, and its place there. */
interface Packed {
  path: string;
  place: number;
}

const opening = new Map<string, Promise<DotTotals | null>>();
const opened = new Map<string, OpenSet>();
const files = new Map<string, Promise<ArrayBuffer>>();

async function get(path: string): Promise<Response> {
  const response = await fetch(`${BASE}/${path}`);
  if (!response.ok) throw new Error(`Dots: ${path} answered ${response.status}`);
  return response;
}

function namesOf(files: SetIndex['files']): Set<string> {
  const names = Object.entries(files).flatMap(([zoom, byCover]) =>
    Object.entries(byCover).flatMap(([over, tiles]) => tiles.map((tile) => `${zoom}/${over}/${tile}`)),
  );
  return new Set(names);
}

/** The main index, asked for afresh for each set: the browser keeps the last answer. */
async function readMainIndex(): Promise<MainIndex> {
  const index = (await (await get('index.json')).json()) as MainIndex;
  if (index.format !== FORMAT) throw new Error(`Dots: format ${index.format} is not supported`);
  return index;
}

/** A set's places near the poles. */
async function readPoles(path: string | undefined, dotSet: string): Promise<readonly PolarDot[]> {
  if (!path) return [];
  try {
    const sets = (await (await get(path)).json()) as Record<string, PolarDot[]>;
    return sets[dotSet] ?? [];
  } catch {
    // The rest of the world is still worth drawing.
    return [];
  }
}

async function openSet(dotSet: string): Promise<DotTotals | null> {
  const main = await readMainIndex();
  const isEvery = dotSet === EVERY_DOT;
  const folder = isEvery ? main.version : main.groups?.[dotSet];
  if (!folder) return null;
  const poles = readPoles(main.poles, dotSet);
  const index = isEvery ? main : ((await (await get(`${folder}/index.json`)).json()) as SetIndex);
  opened.set(dotSet, { folder, files: namesOf(index.files) });
  const { places, records } = index;
  return { places, records, snapshot: main.snapshot, share: records / main.records, poles: await poles };
}

/**
 * Loads the list of a set's files, once; its tiles are empty until it is in.
 * @returns What the set holds, or null when the bake has no such group.
 * @throws Error when there is no list, or it is in a format this page can't read. The next call tries again.
 */
export function loadDotSet(dotSet: string): Promise<DotTotals | null> {
  const loading = opening.get(dotSet) ?? openSet(dotSet);
  opening.set(dotSet, loading);
  loading.catch(() => opening.delete(dotSet));
  return loading;
}

/** A file's bytes, kept while it is among the last ones asked for. */
function fileBytes(path: string): Promise<ArrayBuffer> {
  const bytes = files.get(path) ?? get(path).then((response) => response.arrayBuffer());
  files.delete(path);
  files.set(path, bytes);
  if (files.size > MOST_FILES) files.delete(files.keys().next().value!);
  // A failed file is asked for again next time.
  bytes.catch(() => files.delete(path));
  return bytes;
}

/** Finds the file a tile is in, if its corner of the world has dots: under itself, or a tile over it. */
function findFile(set: OpenSet, [zoom, column, row]: Tile): Packed | undefined {
  for (let over = zoom; over >= 0; over--) {
    const depth = zoom - over;
    const name = `${zoom}/${over}/${column >> depth}-${row >> depth}`;
    if (set.files.has(name)) {
      const side = 2 ** depth;
      return { path: `${set.folder}/${name}.bin`, place: (row % side) * side + (column % side) };
    }
  }
  return undefined;
}

/** Loads the files of the tiles around one, so that their dots are ready as the map pans to them. */
function loadAround(set: OpenSet, [zoom, column, row]: Tile): void {
  const across = 2 ** zoom;
  for (const nearColumn of [column - 1, column, column + 1]) {
    for (const nearRow of [row - 1, row, row + 1]) {
      const packed = findFile(set, [zoom, (nearColumn + across) % across, nearRow]);
      // One that fails is asked for again when the map needs it.
      if (packed && !files.has(packed.path)) fileBytes(packed.path).catch(() => undefined);
    }
  }
}

/** One tile out of a file; none when it has no dots. */
function tileIn(file: ArrayBuffer, wanted: number): Uint8Array<ArrayBuffer> | undefined {
  const [count = 0] = new Uint32Array(file, 0, 1);
  const entries = new Uint32Array(file, COUNT_BYTES, count * ENTRY_NUMBERS);
  let start = COUNT_BYTES + entries.byteLength;
  for (let index = 0; index < entries.length; index += ENTRY_NUMBERS) {
    const [place, length] = entries.subarray(index, index + ENTRY_NUMBERS) as unknown as [number, number];
    if (place === wanted) return new Uint8Array(file, start, length);
    start += length;
  }
  return undefined;
}

function unzip(bytes: Uint8Array<ArrayBuffer>): Promise<ArrayBuffer> {
  return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}

/** Answers MapLibre's requests for dot tiles, for every map on the page. */
export async function answerDotTile({ url }: Pick<RequestParameters, 'url'>): Promise<{ data: ArrayBuffer }> {
  const [dotSet, ...numbers] = url.split('://')[1]!.split('/');
  const set = opened.get(dotSet!);
  if (!set) return { data: new ArrayBuffer(0) };
  const tile = numbers.map(Number) as unknown as Tile;
  const packed = findFile(set, tile);
  const file = packed && (await fileBytes(packed.path));
  loadAround(set, tile);
  const bytes = file && tileIn(file, packed.place);
  return { data: bytes ? await unzip(bytes) : new ArrayBuffer(0) };
}
