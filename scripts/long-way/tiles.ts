/** GBIF's map tiles, read as points and boxes in degrees, kept on disk so a stopped bake carries on where it was. */
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { VectorTile } from '@mapbox/vector-tile';
import pLimit from 'p-limit';
import { PbfReader } from 'pbf';

const TILE_BASE = 'https://api.gbif.org/v2/map/occurrence';
export const INAT_BASE = 'https://api.inaturalist.org/';
const CACHE_DIR = '.cache/long-way';
const LAYER = 'occurrence';
const MAX_TRIES = 8;
const FIRST_PAUSE_MS = 2000;
const TOO_MANY_REQUESTS = 429;
const SERVER_ERROR = 500;

/** As many requests at once as the app's own build allows itself. */
const limit = pLimit(5);
/** iNaturalist asks for about one request a second. */
const inatLimit = pLimit(1);
const INAT_PAUSE_MS = 1000;
const pause = (milliseconds: number) => new Promise((resolve) => setTimeout(resolve, milliseconds));

export interface TileRef {
  zoom: number;
  column: number;
  row: number;
}

/** One mark on a tile: where its middle is, and how many records it stands for. */
export interface TileMark {
  lng: number;
  lat: number;
  total: number;
}

/** Fetches a file, waiting longer each time GBIF asks for a rest. An empty tile gives no bytes. */
async function download(url: string): Promise<Buffer> {
  for (let attempt = 0; attempt < MAX_TRIES; attempt++) {
    const response = await fetch(url).catch(() => null);
    if (response && response.status < SERVER_ERROR && response.status !== TOO_MANY_REQUESTS) {
      return response.status === 200 ? Buffer.from(await response.arrayBuffer()) : Buffer.alloc(0);
    }
    await pause(FIRST_PAUSE_MS * 2 ** attempt);
  }
  throw new Error(`GBIF kept refusing ${url}`);
}

/** A URL's bytes, from disk if they were fetched before. */
export async function cached(url: string): Promise<Buffer> {
  const file = join(CACHE_DIR, createHash('md5').update(url).digest('hex'));
  const saved = await readFile(file).catch(() => null);
  if (saved) return saved;
  const body = url.startsWith(INAT_BASE)
    ? await inatLimit(() => download(url).finally(() => pause(INAT_PAUSE_MS)))
    : await limit(() => download(url));
  await mkdir(CACHE_DIR, { recursive: true });
  await writeFile(file, body);
  return body;
}

/** Web Mercator, from a share of the world's width and height to degrees. */
function toDegrees(across: number, down: number): { lng: number; lat: number } {
  return { lng: across * 360 - 180, lat: (Math.atan(Math.sinh(Math.PI * (1 - 2 * down))) * 180) / Math.PI };
}

/** The share of the world's height at a latitude. */
export function mercatorDown(lat: number): number {
  const radians = (lat * Math.PI) / 180;
  return (1 - Math.asinh(Math.tan(radians)) / Math.PI) / 2;
}

/** The marks on a tile, leaving out those in the margin that belong to the next tile. */
function readMarks(body: Buffer, tile: TileRef): TileMark[] {
  if (body.length === 0) return [];
  const layer = new VectorTile(new PbfReader(body)).layers[LAYER];
  if (!layer) return [];
  const tilesAcross = 2 ** tile.zoom;
  return Array.from({ length: layer.length }, (_item, index) => layer.feature(index)).flatMap((feature) => {
    const [west, south, east, north] = feature.bbox();
    const [across, down] = [(west! + east!) / 2 / layer.extent, (south! + north!) / 2 / layer.extent];
    if (across < 0 || across >= 1 || down < 0 || down >= 1) return [];
    const place = toDegrees((tile.column + across) / tilesAcross, (tile.row + down) / tilesAcross);
    return [{ ...place, total: Number(feature.properties['total']) }];
  });
}

/** Every recorded place of a taxon (or of everything), to within about 80 km, in any month. */
export async function recordedPlaces(taxonKey?: number): Promise<TileMark[]> {
  const taxon = taxonKey === undefined ? '' : `&taxonKey=${taxonKey}`;
  const body = await cached(`${TILE_BASE}/density/0/0/0.mvt?srs=EPSG:3857${taxon}`);
  return readMarks(body, { zoom: 0, column: 0, row: 0 });
}

/** The taxon's records in one month on one tile, gathered into boxes a 32nd of the tile wide. */
export async function monthlyPlaces(taxonKey: number, month: number, tile: TileRef): Promise<TileMark[]> {
  const query = `srs=EPSG:3857&taxonKey=${taxonKey}&month=${month}&hasCoordinate=true&hasGeospatialIssue=false`;
  const body = await cached(`${TILE_BASE}/adhoc/${tile.zoom}/${tile.column}/${tile.row}.mvt?${query}`);
  return readMarks(body, tile);
}
