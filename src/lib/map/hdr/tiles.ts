/** The dots of the HDR mode by tile, read from the same files as the map's own (dotTiles.ts). */
import { answerDotTile, dotTilesUrl } from '../dotTiles';
import { decodeDotTile } from '../hexDecoder';
import { DOT_NUMBERS } from './readDots';

/** Dots kept on the graphics card, at 12 bytes each: several screens' worth. */
const MOST_DOTS = 3_000_000;

/** A tile of a set of dots. */
export interface TilePlace {
  z: number;
  x: number;
  y: number;
}

/** The tiles read so far. */
export interface HdrTiles<Kept> {
  /** A tile, once read; undefined until then, or if it was never asked for. */
  get: (tile: TilePlace) => Kept | undefined;
  /** Reads a tile, unless it has been read or is on its way. */
  load: (tile: TilePlace) => void;
  /** Lets go of the tiles used longest ago past the most kept, but never of the last ones used, which are on screen. */
  trim: (used: number) => void;
  /** Lets go of every tile. */
  clear: () => void;
}

/** What to do with the tiles read. */
interface TileKeeping<Kept> {
  /** Turns a tile's dots into what is kept of them. */
  keep: (dots: Float32Array<ArrayBuffer>) => Kept;
  /** Lets go of what was kept. */
  drop: (kept: Kept) => void;
  /** Called when a tile is in. */
  onLoad: () => void;
}

const keyOf = ({ z, x, y }: TilePlace) => `${z}/${x}/${y}`;

/** Tiles in the order they were last used, and how many dots they hold. */
function createTileStore<Kept>(drop: (kept: Kept) => void) {
  const tiles = new Map<string, { kept: Kept; count: number }>();
  let total = 0;

  const remove = (key: string) => {
    const { kept, count } = tiles.get(key)!;
    tiles.delete(key);
    total -= count;
    drop(kept);
  };
  return {
    has: (key: string) => tiles.has(key),
    use(key: string): Kept | undefined {
      const found = tiles.get(key);
      if (!found) return undefined;
      tiles.delete(key);
      tiles.set(key, found);
      return found.kept;
    },
    add(key: string, kept: Kept, count: number) {
      tiles.set(key, { kept, count });
      total += count;
    },
    trim(used: number) {
      for (const key of tiles.keys()) {
        if (total <= MOST_DOTS || tiles.size <= used) return;
        remove(key);
      }
    },
    clear: () => [...tiles.keys()].forEach(remove),
  };
}

/** Reads a tile's dots. */
async function readTile(name: string, key: string): Promise<Float32Array<ArrayBuffer>> {
  const { data } = await answerDotTile({ url: dotTilesUrl(name).replace('{z}/{x}/{y}', key) });
  return data.byteLength > 0 ? decodeDotTile(data) : new Float32Array();
}

/** Keeps a set's dots by tile. */
export function createHdrTiles<Kept>(name: string, { keep, drop, onLoad }: TileKeeping<Kept>): HdrTiles<Kept> {
  const store = createTileStore(drop);
  const loading = new Set<string>();
  let isCleared = false;

  const read = async (key: string): Promise<void> => {
    try {
      const dots = await readTile(name, key);
      if (isCleared) return;
      store.add(key, keep(dots), dots.length / DOT_NUMBERS);
      onLoad();
    } catch {
      // The next frame asks again.
    } finally {
      loading.delete(key);
    }
  };

  return {
    get: (tile) => store.use(keyOf(tile)),
    load(tile) {
      const key = keyOf(tile);
      if (store.has(key) || loading.has(key)) return;
      loading.add(key);
      void read(key);
    },
    trim: store.trim,
    clear() {
      isCleared = true;
      store.clear();
    },
  };
}
