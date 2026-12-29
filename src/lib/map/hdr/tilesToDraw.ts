/**
 * Which tiles the dots' light is drawn from: those in view, and whatever stands in for one not in yet. The tiles round the
 * view are loaded too, so that a quick pan finds them in.
 */
import type { Map as MlMap } from 'maplibre-gl';
import type { HdrTiles, TilePlace } from './tiles';

/** How much coarser a tile may be to stand in for one not in yet. */
const MOST_COARSER = 3;
/** The width of a tile in the units its dots are placed in. */
const TILE_UNITS = 8192;

/** A part of a tile, in the units its dots are placed in. */
export type TileArea = readonly [left: number, top: number, right: number, bottom: number];

/** A tile on the map; `wrap` is the copy of the world it is in. */
export type PlacedTile = TilePlace & { wrap: number };

/** A tile to draw, or only a part of it. */
export interface DrawnTile {
  tile: PlacedTile;
  area?: TileArea;
}

/** The tiles to draw for a view. */
export interface TilesToDraw {
  drawn: DrawnTile[];
  /** Whether every tile in view is in. */
  isFull: boolean;
  /** How many tiles the view needs kept. */
  used: number;
}

type AnyTiles = Pick<HdrTiles<unknown>, 'get' | 'load'>;

const coarserBy = ({ z, x, y }: TilePlace, steps: number): TilePlace => ({
  z: z - steps,
  x: x >> steps,
  y: y >> steps,
});

const finer = ({ z, x, y, wrap }: PlacedTile): PlacedTile[] =>
  [0, 1, 2, 3].map((corner) => ({ z: z + 1, x: x * 2 + (corner % 2), y: y * 2 + (corner >> 1), wrap }));

/** Where a tile lies in the one so many steps coarser. */
function areaIn({ x, y }: TilePlace, steps: number): TileArea {
  const across = 2 ** steps;
  const size = TILE_UNITS / across;
  const [left, top] = [(x % across) * size, (y % across) * size];
  return [left, top, left + size, top + size];
}

/**
 * What to draw for a tile not in yet: its own part of a coarser one, or the finer ones that are in. Drawn whole, the
 * coarser one would lie over the tiles beside it and flash.
 */
function standInsFor(tile: PlacedTile, tiles: AnyTiles): DrawnTile[] {
  for (let steps = 1; steps <= Math.min(MOST_COARSER, tile.z); steps++) {
    const candidate = { ...coarserBy(tile, steps), wrap: tile.wrap };
    if (tiles.get(candidate)) return [{ tile: candidate, area: areaIn(tile, steps) }];
  }
  return finer(tile)
    .filter((child) => tiles.get(child))
    .map((child) => ({ tile: child }));
}

/** The tiles touching one, itself included, round the world but not past its top and bottom. */
function tilesAround({ z, x, y }: TilePlace): TilePlace[] {
  const across = 2 ** z;
  const rows = [y - 1, y, y + 1].filter((row) => row >= 0 && row < across);
  return rows.flatMap((row) => [x - 1, x, x + 1].map((column) => ({ z, x: (column + across) % across, y: row })));
}

/**
 * Loads the tiles round the view, and coarse ones that reach further, to stand in when a pan outruns them.
 * @returns How many there are.
 */
function loadAhead(inView: readonly PlacedTile[], tiles: AnyTiles): number {
  const ahead = new Map<string, TilePlace>();
  const add = (tile: TilePlace) => ahead.set(`${tile.z}/${tile.x}/${tile.y}`, tile);
  for (const near of inView.flatMap(tilesAround)) {
    add(near);
    add(coarserBy(near, Math.min(MOST_COARSER, near.z)));
  }
  for (const tile of ahead.values()) {
    // Asking for one that is in marks it as used, or it could be let go of and read again in every frame.
    if (!tiles.get(tile)) tiles.load(tile);
  }
  return ahead.size;
}

/** Finds the tiles to draw for a map's view at a zoom, and loads those missing. */
export function tilesToDraw(map: Pick<MlMap, 'coveringTiles'>, tileZoom: number, tiles: AnyTiles): TilesToDraw {
  // A tile size this small asks for finer tiles than there are, so all of them come at the most zoom allowed.
  const inView = map
    .coveringTiles({ tileSize: 1, maxzoom: tileZoom })
    .map(({ canonical: { z, x, y }, wrap }): PlacedTile => ({ z, x, y, wrap }));
  const missing = inView.filter((tile) => !tiles.get(tile));
  missing.forEach((tile) => tiles.load(tile));
  const isFull = missing.length === 0;
  const ahead = isFull ? loadAhead(inView, tiles) : 0;
  const drawn = inView.flatMap((tile) => (tiles.get(tile) ? [{ tile }] : standInsFor(tile, tiles)));
  return { drawn, isFull, used: drawn.length + ahead };
}
