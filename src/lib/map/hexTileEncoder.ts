/**
 * Builds the vector tiles the map draws the occurrence hexes from (see hexSource.ts), on the hex worker.
 *
 * Decoded tiles are kept here in a compact form, so drawing never copies cells through the page's main thread. A map
 * tile is put together from the grid tiles under it and their neighbours: GBIF repeats a cell in every tile it
 * touches, but only its home tile counts it right, so each cell is drawn with its home tile's count when that is in.
 */
import { fromVectorTileJs } from '@maplibre/vt-pbf';
import { HEX_TILE_LAYER, tilePosition, type Hex, type LngLat, type TileId } from './occGrid';

/** Units across a vector tile: MapLibre's own, as one tile can hold several grid tiles' cells. */
const EXTENT = 8192;
/**
 * How far past a map tile's edges a cell is still put in, in tile units: 8 px on a 512 px tile. One that only just
 * misses the tile can still cover part of its edge pixels, which showed as a hairline gap.
 */
const EDGE_MARGIN = 128;
/** MVT's geometry type for polygons. */
const POLYGON = 3;
/** Decoded tiles kept, the least recently used going first: more than the page keeps, so it rarely asks for a lost one. */
const MAX_STORED_TILES = 1536;

/** A cell as stored: its corners in tile units from its own tile's top left. */
interface StoredCell {
  id: string;
  total: number;
  isHome: boolean;
  /** x, y of each corner in turn. */
  corners: Float32Array;
}

interface StoredTile {
  level: number;
  tile: TileId;
  cells: StoredCell[];
}

/** One grid tile that a map tile is built from. */
export interface TilePart {
  /** The key it was stored under (its URL). */
  key: string;
  /** The key of the baseline's tile its cells are compared with; null for plain counts. */
  baselineKey: string | null;
  /** Its place in grid tiles from the map tile's top left: outside the map tile for a neighbour. */
  dx: number;
  dy: number;
}

/** A map tile to build. */
export interface EncodeOrder {
  /** Its zoom, at most the grid level, and its position. */
  zoom: number;
  tile: TileId;
  level: number;
  parts: TilePart[];
  /** Cells to leave out (known to hold no records). */
  hiddenIds: string[];
}

/** A built map tile, and the keys of any parts no longer stored. */
export interface EncodedTile {
  bytes: ArrayBuffer;
  missing: string[];
}

const stored = new Map<string, StoredTile>();

/** Keeps a decoded tile's cells for the map tiles built later. */
export function storeHexes(key: string, hexes: readonly Hex[], tile: TileId, level: number): void {
  stored.delete(key);
  stored.set(key, { level, tile, cells: hexes.map((hex) => storedCell(hex, tile, level)) });
  if (stored.size > MAX_STORED_TILES) stored.delete(stored.keys().next().value!);
}

function storedCell({ properties, geometry }: Hex, tile: TileId, level: number): StoredCell {
  // The ring's last point repeats its first.
  const ring = geometry.coordinates[0]!.slice(0, -1);
  const corners = new Float32Array(ring.length * 2);
  ring.forEach((corner, index) => {
    const { x, y } = tilePosition(corner as LngLat, level);
    corners[index * 2] = (x - tile.x) * EXTENT;
    corners[index * 2 + 1] = (y - tile.y) * EXTENT;
  });
  return { id: properties.id, total: properties.total, isHome: properties.home, corners };
}

/** A stored tile, marked as just used. */
function recall(key: string): StoredTile | undefined {
  const tile = stored.get(key);
  if (tile) {
    stored.delete(key);
    stored.set(key, tile);
  }
  return tile;
}

/** A cell placed on the map tile being built. */
interface PlacedCell {
  total: number;
  isHome: boolean;
  share: number | undefined;
  ring: { x: number; y: number }[];
}

/** A cell's corners on the map tile, closed; null when it is clear of the tile. */
function placedRing(corners: Float32Array, part: TilePart, scale: number): PlacedCell['ring'] | null {
  const ring: PlacedCell['ring'] = [];
  let [west, east, north, south] = [Infinity, -Infinity, Infinity, -Infinity];
  for (let index = 0; index < corners.length; index += 2) {
    const across = Math.round((corners[index]! + part.dx * EXTENT) * scale);
    const down = Math.round((corners[index + 1]! + part.dy * EXTENT) * scale);
    west = Math.min(west, across);
    east = Math.max(east, across);
    north = Math.min(north, down);
    south = Math.max(south, down);
    ring.push({ x: across, y: down });
  }
  const far = EXTENT + EDGE_MARGIN;
  if (east < -EDGE_MARGIN || west > far || south < -EDGE_MARGIN || north > far) return null;
  ring.push(ring[0]!);
  return ring;
}

/** Which copy of the world a cell on the map tile is in: near the antimeridian one tile can hold two copies of a cell. */
function worldCopy(cell: StoredCell, part: TilePart, order: EncodeOrder): number {
  const shift = order.level - order.zoom;
  let sum = 0;
  for (let index = 0; index < cell.corners.length; index += 2) sum += cell.corners[index]!;
  const across = sum / (cell.corners.length / 2) / EXTENT + part.dx + order.tile.x * 2 ** shift;
  return Math.floor(across / 2 ** order.level);
}

/** Whether a copy of a cell counts it better than the one already placed: its home tile's does, else the higher count. */
const isBetter = (cell: StoredCell, had: PlacedCell | undefined) =>
  !had || (cell.isHome === had.isHome ? cell.total > had.total : cell.isHome);

/** A cell's share of the baseline's records in it; a cell the baseline lacks counts as all. */
function shareOf(cell: StoredCell, baselineTotals: Map<string, number>): number {
  const baselineTotal = baselineTotals.get(cell.id) ?? cell.total;
  return baselineTotal > 0 ? Math.min(1, cell.total / baselineTotal) : 1;
}

/** The cells to draw on a map tile, one per cell and copy of the world. */
function placeCells(order: EncodeOrder, missing: string[]): PlacedCell[] {
  const placed = new Map<string, PlacedCell>();
  const hidden = new Set(order.hiddenIds);
  const scale = 1 / 2 ** (order.level - order.zoom);
  for (const part of order.parts) {
    const tile = recall(part.key);
    const baseline = part.baselineKey === null ? null : recall(part.baselineKey);
    if (!tile) missing.push(part.key);
    if (!tile || baseline === undefined) continue;
    const baselineTotals = baseline && new Map(baseline.cells.map((cell) => [cell.id, cell.total]));
    for (const cell of tile.cells) {
      if (hidden.has(cell.id)) continue;
      const ring = placedRing(cell.corners, part, scale);
      if (!ring) continue;
      const placeKey = `${worldCopy(cell, part, order)}|${cell.id}`;
      if (!isBetter(cell, placed.get(placeKey))) continue;
      const share = baselineTotals ? shareOf(cell, baselineTotals) : undefined;
      placed.set(placeKey, { total: cell.total, isHome: cell.isHome, share, ring });
    }
  }
  return [...placed.values()];
}

/**
 * Builds a map tile from the stored grid tiles.
 * @param order The tile, and the parts it is built from.
 * @returns The tile as MVT bytes, empty when it has no cells.
 */
export function encodeHexTile(order: EncodeOrder): EncodedTile {
  const missing: string[] = [];
  const cells = placeCells(order, missing);
  if (!cells.length) return { bytes: new ArrayBuffer(0), missing };
  const features = cells.map(({ total, share, ring }) => ({
    type: POLYGON,
    extent: EXTENT,
    properties: { level: order.level, total, ...(share !== undefined && { share }) },
    loadGeometry: () => [ring],
  }));
  const layer = {
    version: 2,
    name: HEX_TILE_LAYER,
    extent: EXTENT,
    length: features.length,
    feature: (index: number) => features[index]!,
  };
  const tile = { layers: { [HEX_TILE_LAYER]: layer } } as unknown as Parameters<typeof fromVectorTileJs>[0];
  // Copied out: the writer's buffer is larger than the tile.
  return { bytes: fromVectorTileJs(tile).slice().buffer as ArrayBuffer, missing };
}
