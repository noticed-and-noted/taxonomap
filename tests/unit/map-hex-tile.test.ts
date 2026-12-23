/** Decoded tiles in flat arrays, and the map tiles the hex worker builds from them. */
import { VectorTile } from '@mapbox/vector-tile';
import { PbfReader } from 'pbf';
import { HexTile } from '~/lib/map/hexTile';
import { encodeHexTile, storeHexes, type EncodeOrder, type TilePart } from '~/lib/map/hexTileEncoder';
import { HEX_TILE_LAYER, hexCentre, hexesOf, type Hex, type LngLat, type TileId } from '~/lib/map/occGrid';
import { hexAt, mvt, TILE_EXTENT, type Px } from './helpers/tiles';

const LEVEL = 4;
const TILE: TileId = { x: 8, y: 8 };

/** A tile's hexes, one per ring given, with this many records (GBIF counts each twice in its hex tiles). */
function hexesAt(cells: { ring: Px[]; total: number }[], tile = TILE, level = LEVEL): Hex[] {
  const bytes = mvt(cells.map(({ ring, total }) => ({ ring, total: total * 2 })));
  return hexesOf(new VectorTile(new PbfReader(bytes)), tile, level);
}

const partOf = (key: string, dx = 0, dy = 0, baselineKey: string | null = null): TilePart => ({
  key,
  baselineKey,
  dx,
  dy,
});

/** The cells of a built map tile, with the box each covers across, in shares of the tile. */
function built(order: Partial<EncodeOrder> & { parts: TilePart[] }) {
  const { bytes, missing } = encodeHexTile({ zoom: LEVEL, tile: TILE, level: LEVEL, hiddenIds: [], ...order });
  const layer = bytes.byteLength ? new VectorTile(new PbfReader(bytes)).layers[HEX_TILE_LAYER]! : { length: 0 };
  const cells = Array.from({ length: layer.length }, (_unused, index) => {
    const feature = (layer as VectorTile['layers'][string]).feature(index);
    const [west, , east] = feature.bbox!();
    return { ...feature.properties, middle: (west! + east!) / 2 / feature.extent };
  });
  return { cells, missing };
}

describe('HexTile', () => {
  const inside = { ring: hexAt(2048, 2048), total: 8 };
  const padding = { ring: hexAt(-50, 1000), total: 3 };
  const hexes = hexesAt([inside, padding]);
  const tile = HexTile.of(hexes, LEVEL);

  it('gives back the hexes it was packed from, each the same object every time', () => {
    expect(tile.size).toBe(2);
    expect(tile.hexes()).toEqual(hexes);
    expect(tile.hexes()[0]).toBe(tile.hexes()[0]);
  });

  it('counts only the cells whose centre is in the tile', () => {
    expect(tile.homeTotals()).toEqual([8]);
    expect(tile.homeCell(hexes[0]!.properties.id)).toEqual(hexes[0]);
    expect(tile.homeCell(hexes[1]!.properties.id)).toBeUndefined();
    expect(tile.homeCell('none')).toBeUndefined();
  });

  it('finds the cell at a place, from either side of the antimeridian', () => {
    const [lng, lat] = hexCentre(hexes[0]!);
    expect(tile.cellAt([lng, lat])).toEqual(hexes[0]);
    expect(tile.cellAt([lng - 360, lat])).toEqual(hexes[0]);
    expect(tile.cellAt([lng + 5, lat])).toBeUndefined();
    // In the hex's box but past its slanting side.
    const ring = hexes[0]!.geometry.coordinates[0]! as LngLat[];
    const [east, north] = [0, 1].map((axis) => Math.max(...ring.map((corner) => corner[axis]!)));
    expect(tile.cellAt([east! - 0.001, north! - 0.001])).toBeUndefined();
  });

  it('is empty for no hexes', () => {
    expect(HexTile.of([], LEVEL).homeCell('')).toBeUndefined();
    expect(HexTile.of([], LEVEL).hexes()).toEqual([]);
  });
});

describe('encodeHexTile', () => {
  it('draws a grid tile’s cells where they are, leaving out hidden ones', () => {
    const hexes = hexesAt([
      { ring: hexAt(1024, 2048), total: 8 },
      { ring: hexAt(3072, 2048), total: 5 },
    ]);
    storeHexes('plain', hexes, TILE, LEVEL);
    const { cells, missing } = built({ parts: [partOf('plain')] });
    expect(missing).toEqual([]);
    expect(cells).toMatchObject([
      { level: LEVEL, total: 8 },
      { level: LEVEL, total: 5 },
    ]);
    expect(cells.map(({ middle }) => middle)).toEqual([expect.closeTo(0.25, 2), expect.closeTo(0.75, 2)]);
    const hiddenIds = [hexes[0]!.properties.id];
    expect(built({ parts: [partOf('plain')], hiddenIds }).cells).toMatchObject([{ total: 5 }]);
  });

  it('draws a cell on an edge whole on both sides, counted as its home tile counts it', () => {
    const east = { x: TILE.x + 1, y: TILE.y };
    const nearEdge = TILE_EXTENT - 40;
    storeHexes('home', hexesAt([{ ring: hexAt(nearEdge, 2048), total: 7 }]), TILE, LEVEL);
    storeHexes('beside', hexesAt([{ ring: hexAt(nearEdge - TILE_EXTENT, 2048), total: 90 }], east), east, LEVEL);
    const west = built({ parts: [partOf('home'), partOf('beside', 1)] });
    const right = built({ tile: east, parts: [partOf('beside'), partOf('home', -1)] });
    expect(west.cells).toMatchObject([{ total: 7 }]);
    expect(right.cells).toMatchObject([{ total: 7 }]);
    expect(west.cells[0]!.middle - right.cells[0]!.middle).toBeCloseTo(1, 2);
  });

  it('puts four grid tiles together in one drawn a zoom out, leaving out what is past its edges', () => {
    const cell = [{ ring: hexAt(2048, 2048), total: 1 }];
    const parts = [0, 1, 2].map((dx) => {
      const tile = { x: TILE.x + dx, y: TILE.y };
      storeHexes(`zoomed ${dx}`, hexesAt(cell, tile), tile, LEVEL);
      return partOf(`zoomed ${dx}`, dx);
    });
    const { cells } = built({ zoom: LEVEL - 1, tile: { x: 4, y: 4 }, parts });
    expect(cells.map(({ middle }) => middle)).toEqual([expect.closeTo(0.25, 2), expect.closeTo(0.75, 2)]);
  });

  it('keeps both copies of a cell where one map tile holds two copies of the world', () => {
    const world = { x: 0, y: 0 };
    // Across the antimeridian: drawn at both ends of the world's one tile.
    storeHexes('world', hexesAt([{ ring: hexAt(20, 2048), total: 4 }], world, 0), world, 0);
    const parts = [partOf('world'), partOf('world', 1)];
    const { cells } = built({ zoom: 0, tile: world, level: 0, parts });
    expect(cells.map(({ middle }) => middle)).toEqual([expect.closeTo(0, 1), expect.closeTo(1, 1)]);
  });

  it('gives each cell its share of the baseline’s records, all of them where it has none', () => {
    const rings = [hexAt(1024, 2048), hexAt(3072, 2048)];
    storeHexes('species', hexesAt(rings.map((ring) => ({ ring, total: 5 }))), TILE, LEVEL);
    storeHexes('group', hexesAt([{ ring: rings[0]!, total: 20 }]), TILE, LEVEL);
    const { cells } = built({ parts: [partOf('species', 0, 0, 'group')] });
    expect(cells).toMatchObject([{ share: 0.25 }, { share: 1 }]);
  });

  it('puts in a cell that only just misses the tile, whose edge pixels it can still cover', () => {
    // A hex 200 units across in GBIF's units, its near corner this far short of the west edge.
    const cellAt = (gap: number) => hexesAt([{ ring: hexAt(-100 - gap, 2048), total: 2 }]);
    storeHexes('just past', cellAt(20), TILE, LEVEL);
    storeHexes('well past', cellAt(120), TILE, LEVEL);
    expect(built({ parts: [partOf('just past')] }).cells).toHaveLength(1);
    expect(built({ parts: [partOf('well past')] }).cells).toEqual([]);
  });

  it('takes the higher count of a cell while its home tile is not in', () => {
    const south = { x: TILE.x, y: TILE.y + 1 };
    // One cell just past the west edge, on the corner of two tiles: neither is its home.
    const upper = hexesAt([{ ring: hexAt(-20, TILE_EXTENT - 20), total: 3 }]);
    const lower = hexesAt([{ ring: hexAt(-20, -20), total: 9 }], south);
    expect(lower[0]!.properties.id).toBe(upper[0]!.properties.id);
    storeHexes('upper', upper, TILE, LEVEL);
    storeHexes('lower', lower, south, LEVEL);
    const parts = [partOf('upper'), partOf('lower', 0, 1)];
    expect(built({ parts }).cells).toMatchObject([{ total: 9 }]);
    expect(built({ parts: parts.toReversed() }).cells).toMatchObject([{ total: 9 }]);
  });

  it('counts a cell with no records, here or in the baseline, as all of it', () => {
    storeHexes('none', hexesAt([{ ring: hexAt(2048, 2048), total: 0 }]), TILE, LEVEL);
    expect(built({ parts: [partOf('none', 0, 0, 'none')] }).cells).toMatchObject([{ share: 1 }]);
  });

  it('lets the tile used longest ago go once it holds too many', () => {
    const hexes = hexesAt([{ ring: hexAt(2048, 2048), total: 5 }]);
    storeHexes('used again', hexes, TILE, LEVEL);
    storeHexes('left alone', hexes, TILE, LEVEL);
    built({ parts: [partOf('used again')] });
    for (let index = 0; index < 1535; index++) storeHexes(`filler ${index}`, [], TILE, LEVEL);
    expect(built({ parts: [partOf('used again'), partOf('left alone')] }).missing).toEqual(['left alone']);
  });

  it('says which tiles it no longer has, and draws nothing for them', () => {
    expect(built({ parts: [partOf('never stored')] })).toEqual({ cells: [], missing: ['never stored'] });
    storeHexes('lone', hexesAt([{ ring: hexAt(2048, 2048), total: 5 }]), TILE, LEVEL);
    expect(built({ parts: [partOf('lone', 0, 0, 'no baseline')] }).cells).toEqual([]);
  });
});
