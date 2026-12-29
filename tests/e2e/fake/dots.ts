/** Baked tiles for the journeys through Dots: one place, at the middle of Britain's view, at every zoom, and its birds. */
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { fromVectorTileJs, GeoJSONWrapper } from '@maplibre/vt-pbf';

const PLACE = { lng: -1.5, lat: 52.5, records: 1200 } as const;
const BIRD_RECORDS = 300;
const VERSION = 'fake';
const FINEST = 12;
/** Tiles past this zoom are in the file of the tile over them at this zoom. */
const PACKED = 10;
const EXTENT = 4096;

/** The place, as shares of the world's width and height. */
function shareOfWorld(): { x: number; y: number } {
  const sine = Math.sin((PLACE.lat * Math.PI) / 180);
  return { x: PLACE.lng / 360 + 0.5, y: 0.5 - Math.log((1 + sine) / (1 - sine)) / (4 * Math.PI) };
}

/** One zoom's file, as `scripts/dots/pack.py` writes it: how many tiles, where each is and its length, then the tiles. */
function fileAt(zoom: number, records: number): { over: number; tile: string; bytes: Buffer } {
  const world = shareOfWorld();
  const [across, down] = [world.x * 2 ** zoom, world.y * 2 ** zoom];
  const [column, row] = [Math.floor(across), Math.floor(down)];
  const point: [number, number] = [Math.floor((across - column) * EXTENT), Math.floor((down - row) * EXTENT)];
  const tags = { total: records, zoom };
  const layer = new GeoJSONWrapper([{ type: 1, geometry: [point], tags }], { version: 2, extent: EXTENT });
  layer.name = 'dots';
  const tile = gzipSync(fromVectorTileJs({ layers: { dots: layer } }));
  const over = Math.min(zoom, PACKED);
  const side = 2 ** (zoom - over);
  const header = Uint32Array.from([1, (row % side) * side + (column % side), tile.length]);
  const bytes = Buffer.concat([Buffer.from(header.buffer), tile]);
  return { over, tile: `${Math.floor(column / side)}-${Math.floor(row / side)}`, bytes };
}

/** Writes a set's files, and gives what its index says of them. */
async function writeSet(folder: string, records: number) {
  const files: Record<string, Record<string, string[]>> = {};
  for (let zoom = 0; zoom <= FINEST; zoom++) {
    const { over, tile, bytes } = fileAt(zoom, records);
    files[zoom] = { [over]: [tile] };
    const path = join(folder, `${zoom}/${over}/${tile}.bin`);
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, bytes);
  }
  return { places: 1, records, files };
}

/** Writes the tiles `integrations/baked-maps.ts` adds to the build. */
export async function writeDots(output: string): Promise<void> {
  const birds = join(output, VERSION, 'birds');
  await writeFile(join(birds, 'index.json'), JSON.stringify(await writeSet(birds, BIRD_RECORDS)));
  const everything = await writeSet(join(output, VERSION), PLACE.records);
  const groups = { birds: `${VERSION}/birds` };
  const index = { format: 2, version: VERSION, snapshot: '2026-12-01', ...everything, groups };
  await writeFile(join(output, 'index.json'), JSON.stringify(index));
}
