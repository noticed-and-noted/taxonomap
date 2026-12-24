/** What the bake asks GBIF, kept on disk so a stopped bake carries on where it was. */
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { VectorTile } from '@mapbox/vector-tile';
import pLimit from 'p-limit';
import { PbfReader } from 'pbf';

const API = 'https://api.gbif.org';
const CACHE_DIR = '.cache/patient-zero/gbif';
const MAX_TRIES = 6;
const FIRST_PAUSE_MS = 1000;
/** As many requests at once as the app's own build allows itself. */
const limit = pLimit(5);
const pause = (milliseconds: number) => new Promise((resolve) => setTimeout(resolve, milliseconds));

/** Fetches a file, waiting longer each time GBIF asks for a rest. An empty tile gives no bytes. */
async function download(url: string): Promise<Buffer> {
  for (let attempt = 0; attempt < MAX_TRIES; attempt++) {
    const response = await fetch(url).catch(() => null);
    if (response?.ok) return Buffer.from(await response.arrayBuffer());
    if (response?.status === 404) return Buffer.alloc(0);
    await pause(FIRST_PAUSE_MS * 2 ** attempt);
  }
  throw new Error(`GBIF kept refusing ${url}`);
}

async function cached(path: string): Promise<Buffer> {
  const file = join(CACHE_DIR, createHash('md5').update(path).digest('hex'));
  const saved = await readFile(file).catch(() => null);
  if (saved) return saved;
  const body = await limit(() => download(API + path));
  await mkdir(CACHE_DIR, { recursive: true });
  await writeFile(file, body);
  return body;
}

export interface RecordedPlace {
  lng: number;
  lat: number;
  total: number;
}

/** Where a taxon was recorded up to a year, to within about 80 km: GBIF's one tile of the whole world. */
export async function recordedUpTo(taxonKey: number, year: number): Promise<RecordedPlace[]> {
  const body = await cached(
    `/v2/map/occurrence/density/0/0/0.mvt?srs=EPSG:3857&taxonKey=${taxonKey}&year=1600,${year}`,
  );
  const layer = body.length ? new VectorTile(new PbfReader(body)).layers['occurrence'] : undefined;
  if (!layer) return [];
  return Array.from({ length: layer.length }, (_item, index) => layer.feature(index)).flatMap((feature) => {
    const [west, south, east, north] = feature.bbox();
    const [across, down] = [(west! + east!) / 2 / layer.extent, (south! + north!) / 2 / layer.extent];
    // The tile's margin repeats what lies over the date line.
    if (across < 0 || across >= 1 || down < 0 || down >= 1) return [];
    const lat = (Math.atan(Math.sinh(Math.PI * (1 - 2 * down))) * 180) / Math.PI;
    return [{ lng: across * 360 - 180, lat, total: Number(feature.properties['total']) }];
  });
}

export interface Whereabouts {
  country: string;
  continent: string;
}

interface PlaceLayer {
  type: string;
  title: string;
  isoCountryCode2Digit: string;
}

/** The country and continent a point is in, or null at sea. */
export async function whereabouts(lng: number, lat: number): Promise<Whereabouts | null> {
  const body = await cached(`/v1/geocode/reverse?lat=${lat.toFixed(3)}&lng=${lng.toFixed(3)}`);
  const layers = body.length ? (JSON.parse(body.toString()) as PlaceLayer[]) : [];
  const country = layers.find((layer) => layer.type === 'GADM0')?.isoCountryCode2Digit;
  const continent = layers.find((layer) => layer.type === 'Continent')?.title;
  return country && continent ? { country, continent } : null;
}
