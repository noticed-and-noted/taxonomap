/**
 * The baked dot tiles: one dot for every place with a record, for the trial's one country. `scripts/dots/bake.py` writes
 * the files; the two describe one format. MapLibre asks for tiles at `dots://` URLs, which `answerDotTile` answers from
 * the files, so that a tile with no dots asks for nothing.
 */
import type { RequestParameters } from 'maplibre-gl';

/** The protocol of the dots' tile URLs, to register with MapLibre's `addProtocol` beside `answerDotTile`. */
export const DOT_PROTOCOL = 'dots';
export const DOT_TILES_URL = `${DOT_PROTOCOL}://{z}/{x}/{y}`;
/** The finest tiles, where every place is a dot of its own; on coarser ones, close places share one. */
export const FINEST_DOT_ZOOM = 12;

const DATA_PATH = '/dots';
/** The format `bake.py` writes; a newer one needs a newer page. */
const FORMAT = 1;
/** Tiles past this zoom share a file with the others under the same tile of this zoom. */
const BUNDLED_ZOOM = 10;
const LENGTH_BYTES = 4;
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
  /** The tiles with dots at zoom BUNDLED_ZOOM, as `x-y`. */
  tiles: string[];
}

interface OpenIndex {
  version: string;
  /** The files there are, as `zoom/x-y`. */
  files: Set<string>;
}

let opening: Promise<DotIndex> | null = null;
let opened: OpenIndex | null = null;
const files = new Map<string, Promise<ArrayBuffer>>();

async function get(path: string): Promise<Response> {
  const response = await fetch(`${DATA_PATH}/${path}`);
  if (!response.ok) throw new Error(`Dots: ${path} answered ${response.status}`);
  return response;
}

/** Every file's name: those at BUNDLED_ZOOM, the tiles over them, and the bundles, which go by the same names. */
function namesOf(tiles: string[]): Set<string> {
  const names = new Set<string>();
  for (const tile of tiles) {
    const [column, row] = tile.split('-').map(Number) as [number, number];
    for (let zoom = 0; zoom <= FINEST_DOT_ZOOM; zoom++) {
      const shift = Math.max(0, BUNDLED_ZOOM - zoom);
      names.add(`${zoom}/${column >> shift}-${row >> shift}`);
    }
  }
  return names;
}

async function readIndex(): Promise<DotIndex> {
  const index = (await (await get('index.json')).json()) as DotIndex;
  if (index.format !== FORMAT) throw new Error(`Dots: format ${index.format} is not supported`);
  opened = { version: index.version, files: namesOf(index.tiles) };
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

/** Loads the files around one, so that their dots are ready as the map pans to them. */
function loadAround(version: string, zoom: number, across: number, down: number): void {
  for (const nearAcross of [across - 1, across, across + 1]) {
    for (const nearDown of [down - 1, down, down + 1]) {
      const name = `${zoom}/${nearAcross}-${nearDown}`;
      const path = `${version}/${name}.bin`;
      // One that fails is asked for again when the map needs it.
      if (opened?.files.has(name) && !files.has(path)) fileBytes(path).catch(() => undefined);
    }
  }
}

/** One tile out of a file: the file starts with the length of each of its tiles, row by row. */
function tileIn(file: ArrayBuffer, place: number, count: number): Uint8Array<ArrayBuffer> {
  const lengths = new Uint32Array(file, 0, count);
  const start = lengths.subarray(0, place).reduce((total, length) => total + length, count * LENGTH_BYTES);
  return new Uint8Array(file, start, lengths[place]);
}

function unzip(bytes: Uint8Array<ArrayBuffer>): Promise<ArrayBuffer> {
  return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}

/** Answers MapLibre's requests for dot tiles, for every map on the page. */
export async function answerDotTile({ url }: Pick<RequestParameters, 'url'>): Promise<{ data: ArrayBuffer }> {
  const [zoom, column, row] = url.split('://')[1]!.split('/').map(Number) as [number, number, number];
  const depth = Math.max(0, zoom - BUNDLED_ZOOM);
  const [fileAcross, fileDown] = [column >> depth, row >> depth];
  const name = `${zoom}/${fileAcross}-${fileDown}`;
  const empty = { data: new ArrayBuffer(0) };
  if (!opened?.files.has(name)) return empty;
  const { version } = opened;
  const file = await fileBytes(`${version}/${name}.bin`);
  loadAround(version, zoom, fileAcross, fileDown);
  const across = 1 << depth;
  const tile = tileIn(file, (row % across) * across + (column % across), across * across);
  return tile.length ? { data: await unzip(tile) } : empty;
}
