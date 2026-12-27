/**
 * The baked dot tiles: one dot for every place with a record in the world. `scripts/dots/pack.py` writes the files; the
 * two describe one format. Tiles near each other share a file, which holds those of one zoom under one coarser tile, as
 * coarse as keeps the file small. MapLibre asks for tiles at `dots://` URLs, which `answerDotTile` answers from
 * the files, so that a tile with no dots asks for nothing.
 */
import type { RequestParameters } from 'maplibre-gl';

/** The protocol of the dots' tile URLs, to register with MapLibre's `addProtocol` beside `answerDotTile`. */
export const DOT_PROTOCOL = 'dots';
export const DOT_TILES_URL = `${DOT_PROTOCOL}://{z}/{x}/{y}`;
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

/** Which files the bake wrote. */
export interface DotIndex {
  format: number;
  /** The folder the files are in. */
  version: string;
  /** The date of GBIF's snapshot. */
  snapshot: string;
  places: number;
  records: number;
  /** For each zoom, the tiles that have a file, as `x-y`, by those tiles' own zoom. */
  files: Record<string, Record<string, string[]>>;
}

interface OpenIndex {
  version: string;
  /** The files there are, as `zoom/over/x-y`. */
  files: Set<string>;
}

type Tile = readonly [zoom: number, column: number, row: number];

/** The file a tile is in, and its place there. */
interface Packed {
  path: string;
  place: number;
}

let opening: Promise<DotIndex> | null = null;
let opened: OpenIndex | null = null;
const files = new Map<string, Promise<ArrayBuffer>>();

async function get(path: string): Promise<Response> {
  const response = await fetch(`${BASE}/${path}`);
  if (!response.ok) throw new Error(`Dots: ${path} answered ${response.status}`);
  return response;
}

function namesOf(files: DotIndex['files']): Set<string> {
  const names = Object.entries(files).flatMap(([zoom, byCover]) =>
    Object.entries(byCover).flatMap(([over, tiles]) => tiles.map((tile) => `${zoom}/${over}/${tile}`)),
  );
  return new Set(names);
}

async function readIndex(): Promise<DotIndex> {
  const index = (await (await get('index.json')).json()) as DotIndex;
  if (index.format !== FORMAT) throw new Error(`Dots: format ${index.format} is not supported`);
  opened = { version: index.version, files: namesOf(index.files) };
  return index;
}

/**
 * Loads the list of files, once; tiles are empty until it is in.
 * @throws Error when there is none, or it is in a format this page can't read. The next call tries again.
 */
export function loadDotIndex(): Promise<DotIndex> {
  opening ??= readIndex().catch((error: unknown) => {
    opening = null;
    throw error;
  });
  return opening;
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
function findFile([zoom, column, row]: Tile): Packed | undefined {
  if (!opened) return undefined;
  for (let over = zoom; over >= 0; over--) {
    const depth = zoom - over;
    const name = `${zoom}/${over}/${column >> depth}-${row >> depth}`;
    if (opened.files.has(name)) {
      const side = 2 ** depth;
      return { path: `${opened.version}/${name}.bin`, place: (row % side) * side + (column % side) };
    }
  }
  return undefined;
}

/** Loads the files of the tiles around one, so that their dots are ready as the map pans to them. */
function loadAround([zoom, column, row]: Tile): void {
  const across = 2 ** zoom;
  for (const nearColumn of [column - 1, column, column + 1]) {
    for (const nearRow of [row - 1, row, row + 1]) {
      const packed = findFile([zoom, (nearColumn + across) % across, nearRow]);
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
  const tile = url.split('://')[1]!.split('/').map(Number) as unknown as Tile;
  const packed = findFile(tile);
  const file = packed && (await fileBytes(packed.path));
  loadAround(tile);
  const bytes = file && tileIn(file, packed.place);
  return { data: bytes ? await unzip(bytes) : new ArrayBuffer(0) };
}
