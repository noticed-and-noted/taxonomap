/** Baked tiles for the dots trial's journey: one place, at the middle of Britain's view, at every zoom. */
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { fromVectorTileJs, GeoJSONWrapper } from '@maplibre/vt-pbf';

const PLACE = { lng: -1.5, lat: 52.5, records: 1200 } as const;
const VERSION = 'fake';
const FINEST = 12;
/** Tiles past this zoom share a file with the others under the same tile of this zoom. */
const BUNDLED = 10;
const EXTENT = 4096;

/** The place, as shares of the world's width and height. */
function shareOfWorld(): { x: number; y: number } {
  const sine = Math.sin((PLACE.lat * Math.PI) / 180);
  return { x: PLACE.lng / 360 + 0.5, y: 0.5 - Math.log((1 + sine) / (1 - sine)) / (4 * Math.PI) };
}

/** One zoom's file, as `scripts/dots/bake.py` writes it: the length of each of its tiles, then the tiles. */
function fileAt(zoom: number): { name: string; bytes: Buffer } {
  const world = shareOfWorld();
  const [across, down] = [world.x * 2 ** zoom, world.y * 2 ** zoom];
  const [column, row] = [Math.floor(across), Math.floor(down)];
  const point: [number, number] = [Math.floor((across - column) * EXTENT), Math.floor((down - row) * EXTENT)];
  const tags = { total: PLACE.records, zoom };
  const layer = new GeoJSONWrapper([{ type: 1, geometry: [point], tags }], { version: 2, extent: EXTENT });
  layer.name = 'dots';
  const tile = gzipSync(fromVectorTileJs({ layers: { dots: layer } }));
  const side = 2 ** Math.max(0, zoom - BUNDLED);
  const lengths = new Uint32Array(side * side);
  lengths[(row % side) * side + (column % side)] = tile.length;
  const name = `${zoom}/${Math.floor(column / side)}-${Math.floor(row / side)}`;
  return { name, bytes: Buffer.concat([Buffer.from(lengths.buffer), tile]) };
}

/** Writes the tiles `integrations/baked-maps.ts` adds to the build. */
export async function writeDots(output: string): Promise<void> {
  const files = Array.from({ length: FINEST + 1 }, (_unused, zoom) => fileAt(zoom));
  for (const { name, bytes } of files) {
    const path = join(output, VERSION, `${name}.bin`);
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, bytes);
  }
  const tiles = [files[BUNDLED]!.name.split('/')[1]];
  const index = { format: 1, version: VERSION, snapshot: '2026-12-01', places: 1, records: PLACE.records, tiles };
  await writeFile(join(output, 'index.json'), JSON.stringify(index));
}
