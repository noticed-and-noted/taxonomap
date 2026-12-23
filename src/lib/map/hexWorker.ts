/**
 * Web Worker that decodes GBIF density tiles to hexes and builds the tiles the map draws them from (see
 * hexDecoder.ts), so neither a burst of arriving tiles nor a change of grid level stalls the map's frames.
 */
import { VectorTile } from '@mapbox/vector-tile';
import { PbfReader } from 'pbf';
import { packHexes, packedBuffers, type PackedHexes } from './hexTile';
import { encodeHexTile, storeHexes, type EncodedTile, type EncodeOrder } from './hexTileEncoder';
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
  storeKey?: string | null;
}

/** A map tile to build, tagged likewise. */
export interface EncodeRequest {
  id: number;
  order: EncodeOrder;
}

/** The decoded hexes or built tile, or neither if the tile would not decode. */
export interface WorkerResponse {
  id: number;
  hexes?: Hex[];
  packed?: PackedHexes;
  encoded?: EncodedTile;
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

self.addEventListener('message', ({ data }: MessageEvent<DecodeRequest | EncodeRequest>) => {
  if (!('order' in data)) {
    const response = decodeRequest(data);
    self.postMessage(response, { transfer: response.packed ? packedBuffers(response.packed) : [] });
    return;
  }
  const encoded = encodeHexTile(data.order);
  self.postMessage({ id: data.id, encoded } satisfies WorkerResponse, { transfer: [encoded.bytes] });
});
