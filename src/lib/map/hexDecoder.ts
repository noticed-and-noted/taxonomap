/**
 * Decodes GBIF density tiles, and builds the map's tiles from them, on a Web Worker (hexWorker.ts), falling back to
 * the main thread where workers are unavailable (tests, old browsers) or the worker fails to load.
 */
import { HexTile } from './hexTile';
import type { EncodedTile, EncodeOrder } from './hexTileEncoder';
import type { DecodeRequest, DotsRequest, EncodeRequest, WorkerResponse, WorldRequest } from './hexWorker';
import { decodeHexes, type DecodeOptions, type Hex, type TileId } from './occGrid';
import type { RecordedCells } from './worldCells';

interface Pending {
  resolve: (response: WorkerResponse) => void;
  reject: (error: Error) => void;
}

let worker: Worker | undefined;
let isBroken = false;
let nextId = 0;
const pending = new Map<number, Pending>();

function onAnswer({ data }: MessageEvent<WorkerResponse>) {
  const waiting = pending.get(data.id);
  pending.delete(data.id);
  if (data.hexes || data.packed || data.encoded || data.recorded || data.dots) waiting?.resolve(data);
  else waiting?.reject(new Error('Tile did not decode'));
}

/** The worker failed to load or crashed: fail what it held and decode on the main thread from now on. */
function onBroken() {
  isBroken = true;
  worker?.terminate();
  worker = undefined;
  for (const waiting of pending.values()) waiting.reject(new Error('Tile decoder failed'));
  pending.clear();
}

function decoder(): Worker | undefined {
  if (worker || isBroken || typeof Worker === 'undefined') return worker;
  worker = new Worker(new URL('./hexWorker.ts', import.meta.url), { type: 'module' });
  worker.addEventListener('message', onAnswer);
  worker.addEventListener('error', onBroken);
  return worker;
}

/** Starts the worker loading before any tile needs it, so the first tiles don't wait for it. */
export function warmHexDecoder(): void {
  decoder();
}

/** Sends a request to the worker and resolves its answer. */
function ask(
  target: Worker,
  request: Omit<DecodeRequest, 'id'> | Omit<EncodeRequest, 'id'> | Omit<WorldRequest, 'id'> | Omit<DotsRequest, 'id'>,
  transfer: Transferable[] = [],
): Promise<WorkerResponse> {
  const id = nextId++;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    target.postMessage({ ...request, id }, transfer);
  });
}

/**
 * Decode a GBIF density tile (MVT bytes) to hexes, off the main thread when it can.
 * @param data The tile's bytes; handed to the worker, so unusable afterwards.
 * @param tile The tile's position.
 * @param level Its grid level.
 * @param options What to keep of each hex.
 * @returns The tile's hexes.
 * @throws When the bytes do not decode as a tile.
 */
export async function decodeOffThread(
  data: ArrayBuffer,
  tile: TileId,
  level: number,
  options: DecodeOptions = {},
): Promise<Hex[]> {
  const target = decoder();
  if (!target) return decodeHexes(data, tile, level, options);
  return (await ask(target, { data, tile, level, options }, [data])).hexes!;
}

/**
 * Decode a GBIF density tile for the occurrence layer: as `decodeOffThread`, but packed, which costs the page next to
 * nothing to receive and keep.
 * @param storeKey Keeps the hexes on the worker under this key, for `encodeOffThread` to build map tiles from.
 */
export async function decodeTile(data: ArrayBuffer, tile: TileId, level: number, storeKey: string): Promise<HexTile> {
  const target = decoder();
  if (target) {
    return new HexTile((await ask(target, { data, tile, level, isPacked: true, storeKey }, [data])).packed!);
  }
  const hexes = await decodeHexes(data, tile, level);
  (await import('./hexTileEncoder')).storeHexes(storeKey, hexes, tile, level);
  return HexTile.of(hexes, level);
}

/**
 * Reads where a filter has records from its whole-world tile (worldCells.ts), off the main thread when it can.
 * @param world The tile's bytes; handed to the worker, so unusable afterwards.
 * @throws When the bytes do not decode as a tile.
 */
export async function decodeWorldTile(world: ArrayBuffer): Promise<RecordedCells> {
  const target = decoder();
  if (target) return (await ask(target, { world }, [world])).recorded!;
  const [{ VectorTile }, { PbfReader }, { recordedCells }] = await Promise.all([
    import('@mapbox/vector-tile'),
    import('pbf'),
    import('./worldCells'),
  ]);
  return recordedCells(new VectorTile(new PbfReader(world)));
}

/**
 * Reads the dots of a baked tile for the dots' glow, off the main thread when it can.
 * @param dotTile The tile's bytes; handed to the worker, so unusable afterwards.
 * @throws When the bytes do not decode as a tile.
 */
export async function decodeDotTile(dotTile: ArrayBuffer): Promise<Float32Array<ArrayBuffer>> {
  const target = decoder();
  if (target) return (await ask(target, { dotTile }, [dotTile])).dots!;
  const [{ VectorTile }, { PbfReader }, { readDots }] = await Promise.all([
    import('@mapbox/vector-tile'),
    import('pbf'),
    import('./hdr/readDots'),
  ]);
  return readDots(new VectorTile(new PbfReader(dotTile)));
}

/**
 * Builds one of the map's hex tiles from decoded tiles kept earlier, off the main thread when it can.
 * @param order The tile, and the kept tiles it is built from.
 * @returns Its MVT bytes, and any kept tiles since lost.
 */
export async function encodeOffThread(order: EncodeOrder): Promise<EncodedTile> {
  const target = decoder();
  if (target) return (await ask(target, { order })).encoded!;
  return (await import('./hexTileEncoder')).encodeHexTile(order);
}
