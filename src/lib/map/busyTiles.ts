/** The busiest dots of each baked tile, those that glow, read from the same files as the map's dots (dotTiles.ts). */
import { VectorTile } from '@mapbox/vector-tile';
import { PbfReader } from 'pbf';
import { dotStep, FIRST_GLOW_STEP } from './dotScale';
import { answerDotTile, dotTilesUrl } from './dotTiles';

/** A tile's width in the numbers MapLibre's projection takes. */
const TILE_UNITS = 8192;
/** Tiles kept: several screens' worth. */
const MOST_TILES = 512;

/** A tile of a set of dots. */
export interface TilePlace {
  z: number;
  x: number;
  y: number;
}

/** Which dots to read: a set's, and its share of all the records, which sets how many records are busy. */
export interface DotsShown {
  name: string;
  share: number;
}

/** A tile's busiest dots, three numbers each: across, down, and how many colour steps past the first that glows. */
export function readBusyDots(data: ArrayBuffer, zoom: number, share: number): Float32Array<ArrayBuffer> {
  const layer = data.byteLength > 0 ? new VectorTile(new PbfReader(data)).layers['dots'] : undefined;
  if (!layer) return new Float32Array();
  const stepOf = dotStep(zoom, share);
  const scale = TILE_UNITS / layer.extent;
  const busy: { step: number; numbers: number[] }[] = [];
  for (let index = 0; index < layer.length; index++) {
    const feature = layer.feature(index);
    const step = stepOf(Number(feature.properties['total'])) - FIRST_GLOW_STEP;
    if (step < 0) continue;
    const places = feature.loadGeometry().flat();
    busy.push({ step, numbers: places.flatMap(({ x, y }) => [x * scale, y * scale, step]) });
  }
  // The busiest last, so on top.
  busy.sort((left, right) => left.step - right.step);
  return Float32Array.from(busy.flatMap(({ numbers }) => numbers));
}

/** The tiles read so far. */
export interface BusyTiles<Kept> {
  /** A tile, once read; undefined until then, or if it was never asked for. */
  get: (tile: TilePlace) => Kept | undefined;
  /** Reads a tile, unless it has been read or is on its way. */
  load: (tile: TilePlace) => void;
}

function urlOf(name: string, { z, x, y }: TilePlace): string {
  return dotTilesUrl(name).replace('{z}', String(z)).replace('{x}', String(x)).replace('{y}', String(y));
}

/** What to do with the tiles read. */
interface TileKeeping<Kept> {
  /** Turns a tile's dots into what is kept of them. */
  keep: (dots: Float32Array<ArrayBuffer>) => Kept;
  /** Lets go of what was kept, when newer tiles take its place. */
  drop: (kept: Kept) => void;
  /** Called when a tile is in. */
  onLoad: () => void;
}

/** Keeps a set's busiest dots by tile. */
export function createBusyTiles<Kept>(
  { name, share }: DotsShown,
  { keep, drop, onLoad }: TileKeeping<Kept>,
): BusyTiles<Kept> {
  const tiles = new Map<string, Kept>();
  const loading = new Set<string>();

  /** Puts a tile last, as the latest used, and drops the one used longest ago past the most kept. */
  const store = (url: string, kept: Kept) => {
    tiles.delete(url);
    tiles.set(url, kept);
    const [[oldestUrl, oldest]] = tiles as unknown as [[string, Kept]];
    if (tiles.size <= MOST_TILES) return;
    tiles.delete(oldestUrl);
    drop(oldest);
  };
  const read = async (url: string, zoom: number): Promise<void> => {
    try {
      const { data } = await answerDotTile({ url });
      store(url, keep(readBusyDots(data, zoom, share)));
      onLoad();
    } catch {
      // The map's own dots are missing there too; the next frame asks again.
    } finally {
      loading.delete(url);
    }
  };

  return {
    get(tile) {
      const url = urlOf(name, tile);
      const kept = tiles.get(url);
      if (kept !== undefined) store(url, kept);
      return kept;
    },
    load(tile) {
      const url = urlOf(name, tile);
      if (tiles.has(url) || loading.has(url)) return;
      loading.add(url);
      void read(url, tile.z);
    },
  };
}
