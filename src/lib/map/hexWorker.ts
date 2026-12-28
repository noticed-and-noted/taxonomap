/**
 * Web Worker that decodes GBIF density tiles to hexes and builds the tiles the map draws them from (see
 * hexDecoder.ts), so neither a burst of arriving tiles nor a change of grid level stalls the map's frames.
 */
import { VectorTile } from '@mapbox/vector-tile';
import { PbfReader } from 'pbf';
import { readDots } from './hdr/readDots';
import { packHexes, packedBuffers, type PackedHexes } from './hexTile';
import { encodeHexTile, storeHexes, type EncodedTile, type EncodeOrder } from './hexTileEncoder';
import { recordedCells, type RecordedCells } from './worldCells';
import { hexesOf, type DecodeOptions, type Hex, type TileId } from './occGrid';

/** A tile to decode, tagged so its answer finds its caller. */
export interface DecodeRequest {
  id: number;
  data: ArrayBuffer;
  tile: TileId;
  level: number;
  options?: DecodeOptions;
  /** Answers with the hexes packed (hexTile.ts). */
  isPacked?: boolean;
  /** Keeps the hexes on the worker under this key, for the map tiles built from them. */
  storeKey?: string;
}

/** A map tile to build, tagged likewise. */
export interface EncodeRequest {
  id: number;
  order: EncodeOrder;
}

/** A filter's whole-world tile to read (worldCells.ts), tagged likewise. */
export interface WorldRequest {
  id: number;
  world: ArrayBuffer;
}

/** A baked tile of dots to read (hdr/readDots.ts), tagged likewise. */
export interface DotsRequest {
  id: number;
  dotTile: ArrayBuffer;
}

/** The decoded hexes or built tile, or neither if the tile would not decode. */
export interface WorkerResponse {
  id: number;
  hexes?: Hex[];
  packed?: PackedHexes;
  encoded?: EncodedTile;
  recorded?: RecordedCells;
  dots?: Float32Array<ArrayBuffer>;
}

/**
 * Decodes one request's tile.
 * @param request The tile bytes and where they belong.
 * @returns Its hexes, or none of either form when the bytes are not a tile.
 */
export function decodeRequest(request: DecodeRequest): WorkerResponse {
  const { id, data, tile, level, options, isPacked, storeKey } = request;
  try {
    const hexes = data.byteLength ? hexesOf(new VectorTile(new PbfReader(data)), tile, level, options) : [];
    if (storeKey) storeHexes(storeKey, hexes, tile, level);
    return isPacked ? { id, packed: packHexes(hexes, level) } : { id, hexes };
  } catch {
    // The caller treats a missing answer as a failed tile and asks again next plan.
    return { id };
  }
}

/** Reads a whole-world tile: where its records are, or nothing when the bytes are not a tile. */
function worldRequest({ id, world }: WorldRequest): WorkerResponse {
  try {
    return { id, recorded: recordedCells(new VectorTile(new PbfReader(world))) };
  } catch {
    // Without it the map asks for every tile, as it does while this loads.
    return { id };
  }
}

/** Reads a tile's dots, or nothing when the bytes are not a tile. */
function dotsRequest({ id, dotTile }: DotsRequest): WorkerResponse {
  try {
    return { id, dots: readDots(new VectorTile(new PbfReader(dotTile))) };
  } catch {
    // The caller asks again when it next draws the tile.
    return { id };
  }
}

/** Any request the worker takes. */
export type WorkerRequest = DecodeRequest | EncodeRequest | WorldRequest | DotsRequest;

/** Answers any request. */
function answer(request: WorkerRequest): WorkerResponse {
  if ('dotTile' in request) return dotsRequest(request);
  if ('order' in request) return { id: request.id, encoded: encodeHexTile(request.order) };
  return 'world' in request ? worldRequest(request) : decodeRequest(request);
}

/** The buffers to hand over with an answer rather than copy. */
function buffersOf({ packed, encoded, recorded, dots }: WorkerResponse): ArrayBuffer[] {
  if (packed) return packedBuffers(packed);
  return [encoded?.bytes, recorded?.buffer, dots?.buffer].filter((buffer) => buffer !== undefined);
}

self.addEventListener('message', ({ data }: MessageEvent<WorkerRequest>) => {
  const response = answer(data);
  self.postMessage(response, { transfer: buffersOf(response) });
});
