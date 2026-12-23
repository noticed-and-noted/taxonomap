/**
 * The map's occurrence layer: which tiles it asks for and in what order,
 * when it swaps in a new set of cells or passes on changes, and how it
 * reacts to drags, flights, filter changes and failures. MapLibre is
 * replaced by a flat Web Mercator map with the same methods.
 */
import { VectorTile } from '@mapbox/vector-tile';
import type { Map as MlMap } from 'maplibre-gl';
import { PbfReader } from 'pbf';
import { $gbifStale, type TileFilter } from '~/lib/gbif';
import { HEX_TILE_LAYER, tileAt } from '~/lib/map/occGrid';
import { answerHexTile } from '~/lib/map/hexSource';
import { storeHexes } from '~/lib/map/hexTileEncoder';
import { createOccLayer as create, type OccLayer } from '~/lib/map/occLayer';
import { WORLD_CELLS_ACROSS } from '~/lib/map/worldCells';
import { hexAt, mvt } from './helpers/tiles';

const WIDTH = 1024;
const HEIGHT = 768;
const LAT_LIMIT = 85.0511;

/** A map W × H px, centred on `center` at `zoom`, that fires its events on demand. */
function fakeMap(options: { zoom?: number; center?: [number, number]; loaded?: boolean } = {}) {
  let zoom = options.zoom ?? 4;
  let center = options.center ?? [0, 0];
  const handlers = new Map<string, Set<(event?: unknown) => void>>();
  /** Handlers added with `once`, which `off` takes away too, as MapLibre's does. */
  const firesOnce = new Set<() => void>();
  const size = () => 512 * 2 ** zoom;
  const world = ([lng, lat]: [number, number]) => {
    const phi = (Math.max(-LAT_LIMIT, Math.min(LAT_LIMIT, lat)) * Math.PI) / 180;
    return [((lng + 180) / 360) * size(), ((1 - Math.log(Math.tan(Math.PI / 4 + phi / 2)) / Math.PI) / 2) * size()];
  };
  const lngLat = (coord: unknown): [number, number] =>
    Array.isArray(coord) ? [coord[0], coord[1]] : [(coord as { lng: number }).lng, (coord as { lat: number }).lat];
  const easeTo = vi.fn();
  const flyTo = vi.fn();
  const map = {
    getCanvas: () => ({ clientWidth: WIDTH, clientHeight: HEIGHT }),
    getZoom: () => zoom,
    getMinZoom: () => 1,
    getCenter: () => ({ lng: center[0], lat: center[1] }),
    getProjection: () => ({ type: 'mercator' }),
    project(coord: unknown) {
      const [worldX, worldY] = world(lngLat(coord));
      const [centreX, centreY] = world(center);
      return { x: worldX! - centreX! + WIDTH / 2, y: worldY! - centreY! + HEIGHT / 2 };
    },
    // Off the world, the point snaps to its edge (as MapLibre's globe snaps to the horizon).
    unproject([worldX, worldY]: [number, number]) {
      const [centreX, centreY] = world(center);
      const viewX = worldX - WIDTH / 2 + centreX!;
      const viewY = Math.max(0, Math.min(size(), worldY - HEIGHT / 2 + centreY!));
      return {
        lng: (viewX / size()) * 360 - 180,
        lat: (Math.atan(Math.sinh(Math.PI * (1 - (2 * viewY) / size()))) * 180) / Math.PI,
      };
    },
    on: (eventName: string, handler: () => void) =>
      void (handlers.get(eventName) ?? handlers.set(eventName, new Set()).get(eventName)!).add(handler),
    off: (eventName: string, handler: () => void) => void handlers.get(eventName)?.delete(handler),
    once(eventName: string, handler: () => void) {
      map.on(eventName, handler);
      firesOnce.add(handler);
    },
    loaded: () => options.loaded ?? true,
    // No style in: drawing the hexes is tested in map-hex-source.test.ts.
    getLayer: () => undefined,
    easeTo,
    flyTo,
  };
  return {
    map: map as unknown as MlMap,
    easeTo,
    flyTo,
    moveTo(target: [number, number], nextZoom = zoom) {
      center = target;
      zoom = nextZoom;
    },
    fire(eventName: string, event?: unknown) {
      for (const handler of [...(handlers.get(eventName) ?? [])]) {
        if (firesOnce.has(handler)) map.off(eventName, handler);
        handler(event);
      }
    },
    listening: (eventName: string) => handlers.get(eventName)?.size ?? 0,
  };
}

/** Gives a fake map a style with the first hex slot, whose other slot's tiles load at once. */
function withStyle(fake: ReturnType<typeof fakeMap>) {
  const refreshTiles = vi.fn();
  const slots = new Map<string, Record<string, unknown>>([
    ['occ-fill', { 'fill-opacity': 0.7, visibility: 'visible' }],
  ]);
  Object.assign(fake.map, {
    refreshTiles,
    getLayer: (id: string) => slots.get(id),
    getSource: () => undefined,
    getFilter: () => undefined,
    addSource: () => {},
    addLayer: ({ id, paint, layout }: { id: string; paint: object; layout: object }) =>
      slots.set(id, { ...paint, ...layout }),
    removeLayer: (id: string) => slots.delete(id),
    getPaintProperty: (id: string, name: string) => slots.get(id)![name],
    setPaintProperty: (id: string, name: string, value: unknown) => (slots.get(id)![name] = value),
    getLayoutProperty: (id: string, name: string) => slots.get(id)![name],
    setLayoutProperty: (id: string, name: string, value: unknown) => (slots.get(id)![name] = value),
    isSourceLoaded: () => true,
  });
  return refreshTiles;
}

/** Layer callbacks, with a filter that can be changed. */
function callbacks(initial: TileFilter = {}) {
  let filter = initial;
  const listeners = new Set<() => void>();
  return {
    o: {
      filter: () => filter,
      onCells: vi.fn<(totals: number[], level: number) => void>(),
      onMoreCells: vi.fn<(totals: number[], level: number) => void>(),
      onLevel: vi.fn(),
      onProgress: vi.fn(),
      onFailed: vi.fn(),
      listenFilter: (callback: () => void) => (listeners.add(callback), () => void listeners.delete(callback)),
    },
    setFilter(next: TileFilter) {
      filter = next;
      listeners.forEach((callback) => callback());
    },
    listeners,
  };
}

interface Asked {
  z: number;
  x: number;
  y: number;
  adhoc: boolean;
  signal: AbortSignal;
}

/**
 * How the fake GBIF answers a filter's whole-world tile, which the layer asks for to skip tiles far from any records:
 * by default a refusal, so every tile is asked for. World tiles are left out of the tiles asked for.
 */
let worldTile: () => Response | ArrayBuffer = () => new Response('refused', { status: 400 });
const worldTilesAsked: string[] = [];

/** Whether a tile URL asks for a filter's whole-world tile, rather than a zoom-0 tile of the map's own grid. */
const isWorldTile = (url: string) => new URL(url).searchParams.get('hexPerTile') === String(WORLD_CELLS_ACROSS);

/** Tile requests, answered by `answer`; a tile with no answer gets one hex at its centre. */
function network(
  answer: (asked: Asked) => Response | ArrayBuffer | Promise<Response | ArrayBuffer> | undefined = () => undefined,
) {
  const asked: Asked[] = [];
  vi.stubGlobal('fetch', async (url: string, requestInit: RequestInit) => {
    const [, kind, zoom, tileX, tileY] = /\/(density|adhoc)\/(\d+)\/(\d+)\/(\d+)\.mvt/.exec(url)!;
    const request = {
      z: Number(zoom),
      x: Number(tileX),
      y: Number(tileY),
      adhoc: kind === 'adhoc',
      signal: requestInit.signal!,
    };
    if (isWorldTile(url)) {
      worldTilesAsked.push(url);
      const world = worldTile();
      return world instanceof Response ? world : new Response(world);
    }
    asked.push(request);
    const out = (await answer(request)) ?? mvt([{ ring: hexAt(2048, 2048), total: 2 * (request.x + 1) }]);
    return out instanceof Response ? out : new Response(out);
  });
  return asked;
}

/** A response held until released; it rejects if its request is aborted first, unless told to ignore that. */
function gate() {
  const held: (() => void)[] = [];
  return {
    hold(asked: Asked, { ignoreAbort = false } = {}) {
      return new Promise<ArrayBuffer>((resolve, reject) => {
        held.push(() => resolve(mvt([{ ring: hexAt(2048, 2048), total: 4 }])));
        if (!ignoreAbort)
          asked.signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')));
      });
    },
    release: () => held.splice(0).forEach((resolve) => resolve()),
  };
}

/** Let fetches, decoding and the frame-batched draws run (setImmediate, unlike setTimeout, has no 1 ms floor). */
const settle = async () => {
  for (let attempt = 0; attempt < 30; attempt++) await new Promise((resolve) => setImmediate(resolve));
};
const key = (tile: { x: number; y: number }) => `${tile.x}/${tile.y}`;
const ids = (layer: Pick<OccLayer, 'cells'>) =>
  layer
    .cells()
    .map((cell) => cell.properties.id)
    .sort();

/** Every layer a test makes, destroyed after it so none keeps loading into the next. */
const layers: OccLayer[] = [];
const createOccLayer = (...args: Parameters<typeof create>) => {
  const layer = create(...args);
  layers.push(layer);
  return layer;
};

// The tile decoder is imported on first use; load it up front so a busy machine can't slow the first test.
beforeAll(async () => {
  await Promise.all([import('@mapbox/vector-tile'), import('pbf')]);
});
beforeEach(() => {
  worldTile = () => new Response('refused', { status: 400 });
  worldTilesAsked.length = 0;
  vi.stubGlobal('requestAnimationFrame', (callback: () => void) => setImmediate(callback));
  $gbifStale.set(false);
});
afterEach(async () => {
  layers.splice(0).forEach((layer) => layer.destroy());
  // Cancelled loads still finish in the background, so let them end while the network and frames are faked.
  await settle();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('occurrence layer', () => {
  it('draws a held grid level whatever the view, and the view’s own once let go', async () => {
    const asked = network();
    const map = fakeMap();
    const { o } = callbacks();
    let heldLevel: number | undefined = 5;
    const layer = createOccLayer(map.map, { ...o, heldLevel: () => heldLevel });
    await settle();
    expect(new Set(asked.map((tile) => tile.z))).toEqual(new Set([5]));
    expect(layer.levelAt(4, 0)).toBe(4);
    heldLevel = undefined;
    map.fire('moveend');
    await settle();
    expect(o.onLevel).toHaveBeenLastCalledWith(4);
  });

  it('loads only the view when still, and reuses tiles another layer shares with it', async () => {
    const asked = network();
    const tileCache = new Map();
    const { o } = callbacks();
    createOccLayer(fakeMap().map, o);
    await settle();
    const withRing = asked.length;
    asked.length = 0;
    createOccLayer(fakeMap().map, { ...o, isStill: true, tileCache });
    await settle();
    expect(asked.length).toBeGreaterThan(0);
    expect(asked.length).toBeLessThan(withRing);
    asked.length = 0;
    createOccLayer(fakeMap().map, { ...o, isStill: true, tileCache });
    await settle();
    expect(asked).toEqual([]);
  });

  it('stops loading when it goes idle, and lists the tiles in view at any level', async () => {
    const held = gate();
    const asked = network((request) => held.hold(request));
    const { o, listeners } = callbacks();
    let isIdle = false;
    const layer = createOccLayer(fakeMap().map, { ...o, isIdle: () => isIdle });
    await settle();
    expect(asked.length).toBeGreaterThan(0);
    isIdle = true;
    listeners.forEach((callback) => callback());
    expect(asked.every((request) => request.signal.aborted)).toBe(true);
    expect(o.onProgress).toHaveBeenLastCalledWith(0, 0);
    expect(layer.viewTiles(2).map(key)).toEqual(['2/2', '1/2', '2/1', '1/1']);
  });

  it('loads nothing while idle, and the view once it is shown again', async () => {
    const asked = network();
    const { o, listeners } = callbacks();
    let isIdle = true;
    createOccLayer(fakeMap().map, { ...o, isIdle: () => isIdle });
    await settle();
    expect(asked).toEqual([]);
    expect(o.onProgress).toHaveBeenLastCalledWith(0, 0);
    isIdle = false;
    listeners.forEach((callback) => callback());
    await settle();
    expect(asked.length).toBeGreaterThan(0);
  });

  it('asks nothing for tiles inside a coarser tile of the same records that came back empty', async () => {
    const isEmptyParent = (request: Asked) => request.z === 4 && key(request) === '8/8';
    const asked = network((request) => (isEmptyParent(request) ? new Response(null, { status: 404 }) : undefined));
    const map = fakeMap();
    const { o } = callbacks();
    createOccLayer(map.map, o);
    await settle();
    expect(asked.some(isEmptyParent)).toBe(true);
    asked.length = 0;
    map.moveTo([0, 0], 5);
    map.fire('moveend');
    await settle();
    expect(asked.length).toBeGreaterThan(0);
    expect(asked.every((request) => request.z === 5)).toBe(true);
    expect(asked.filter((request) => request.x >> 1 === 8 && request.y >> 1 === 8)).toEqual([]);
  });

  it('asks once for the records’ world tile, then nothing for tiles it shows have none near', async () => {
    // One world cell with records, just north-east of 0°, 0°: tile 8/7 at zoom 4 (and its near neighbours).
    worldTile = () => mvt([{ ring: hexAt(2049, 2047, 2048 / WORLD_CELLS_ACROSS), total: 5 }]);
    const asked = network();
    const map = fakeMap({ center: [120, 40] });
    const { o } = callbacks({ taxonKeys: [5] });
    createOccLayer(map.map, o);
    await settle();
    expect(worldTilesAsked).toHaveLength(1);
    asked.length = 0;
    map.moveTo([-120, 40]);
    map.fire('moveend');
    await settle();
    // Coarse tiles, loaded in case of a zoom out, are few and asked for whatever the world tile shows.
    const fine = () => asked.filter((request) => request.z === 4);
    expect(fine()).toEqual([]);
    map.moveTo([0, 0]);
    map.fire('moveend');
    await settle();
    expect(fine().map(key)).toContain('8/7');
    expect(fine().every((request) => Math.abs(request.x - 8) <= 1 && Math.abs(request.y - 7) <= 1)).toBe(true);
    expect(worldTilesAsked).toHaveLength(1);
  });

  it('asks for every tile when the world tile will not decode or is cut off', async () => {
    const cutOff = () => new Response(new ReadableStream({ start: (stream) => stream.error(new Error('cut off')) }));
    for (const broken of [() => new Uint8Array([0xff, 0xff, 0xff]).buffer, cutOff]) {
      worldTile = broken;
      const asked = network();
      const map = fakeMap({ center: [120, 40] });
      createOccLayer(map.map, callbacks({ taxonKeys: [5] }).o);
      await settle();
      asked.length = 0;
      map.moveTo([-120, 40]);
      map.fire('moveend');
      await settle();
      expect(asked.some((request) => request.z === 4)).toBe(true);
    }
  });

  it('asks for no world tile with ad hoc filters, whose world tile places records too coarsely', async () => {
    worldTile = () => mvt([{ ring: hexAt(2049, 2047, 2048 / WORLD_CELLS_ACROSS), total: 5 }]);
    const asked = network();
    const map = fakeMap({ center: [-120, 40] });
    const { o } = callbacks({ taxonKeys: [5, 6] });
    createOccLayer(map.map, o);
    await settle();
    expect(worldTilesAsked).toEqual([]);
    expect(asked.length).toBeGreaterThan(0);
  });

  it('keeps one grid level at every latitude when given one to follow', async () => {
    network();
    const { o } = callbacks();
    const layer = createOccLayer(fakeMap().map, { ...o, latitude: () => 0 });
    await settle();
    expect([layer.levelAt(5.2, 0), layer.levelAt(5.2, 60)]).toEqual([5, 5]);
  });

  it('has its cells drawn by the next frame a listener asks for on hearing that loading finished', async () => {
    // The first tile arrives alone, after the rest, so no earlier arrival has a draw queued already.
    const held = gate();
    let isFirst = true;
    network((request) => {
      if (!isFirst) return undefined;
      isFirst = false;
      return held.hold(request);
    });
    const { o } = callbacks();
    const cellsSeen: number[] = [];
    const layer: OccLayer = createOccLayer(fakeMap().map, {
      ...o,
      onProgress: (done, total) => {
        if (done && done === total) requestAnimationFrame(() => cellsSeen.push(layer.cells().length));
      },
    });
    await settle();
    held.release();
    await settle();
    expect(cellsSeen[0]).toBeGreaterThan(0);
  });

  it('loads the view’s tiles centre first, then the ring around them, and draws them as one set', async () => {
    const asked = network();
    const map = fakeMap();
    const { o } = callbacks();
    const layer = createOccLayer(map.map, o);
    await settle();
    expect(o.onLevel).toHaveBeenCalledWith(4);
    expect(key(asked[0]!)).toBe('8/8');
    // The view at zoom 4 spans a few tiles each way; the ring adds a tile on every side.
    // Progress counts every tile fetched, view and ring, but not the coarser ones loaded in case you zoom out.
    const counted = asked.filter((tile) => tile.z === 4).length;
    expect(counted).toBeGreaterThan(1);
    expect(asked.slice(counted).every((tile) => tile.z === 3)).toBe(true);
    expect(asked.length).toBeGreaterThan(counted);
    expect(o.onProgress).toHaveBeenNthCalledWith(1, 0, counted);
    expect(o.onProgress).toHaveBeenLastCalledWith(counted, counted);
    expect(o.onCells).toHaveBeenCalled();
    // The new set is only the view's tiles (asked first); the ring follows as changes.
    const middleOf = (feature: GeoJSON.Feature<GeoJSON.Polygon>): [number, number] => {
      const ring = feature.geometry.coordinates[0]!;
      return [
        ring.reduce((sum, vertex) => sum + vertex[0]!, 0) / ring.length,
        ring.reduce((sum, vertex) => sum + vertex[1]!, 0) / ring.length,
      ];
    };
    const atLevel = asked.filter((tile) => tile.z === 4);
    const [firstSet, level] = o.onCells.mock.calls[0]!;
    expect(level).toBe(4);
    expect(firstSet.length).toBeLessThan(atLevel.length);
    const drawn = layer.cells();
    expect(drawn.map((feature) => key(tileAt(middleOf(feature), 4))).sort()).toEqual(atLevel.map(key).sort());
    const cell = drawn[0]!;
    expect(layer.cellAt(middleOf(cell))).toBe(cell);
    expect(layer.cellAt([170, 0])).toBeUndefined();
    layer.destroy();
  });

  it('finds the cell at a point at any level, wherever it is, from its tile and the ring around it', async () => {
    const asked = network();
    const map = fakeMap();
    const { o } = callbacks();
    const layer = createOccLayer(map.map, o);
    await settle();
    const level = 7;
    const tile = tileAt([120, 40], level);
    // Each fake tile holds one hex at its centre.
    const tileCount = 2 ** level;
    const centre: [number, number] = [
      ((tile.x + 0.5) / tileCount) * 360 - 180,
      (Math.atan(Math.sinh(Math.PI * (1 - (2 * (tile.y + 0.5)) / tileCount))) * 180) / Math.PI,
    ];
    const cell = await layer.findCell(centre, level);
    expect(cell).toBeDefined();
    const atLevel = asked.filter((request) => request.z === level).map(key);
    expect(atLevel).toEqual(expect.arrayContaining([key(tile), key({ x: tile.x + 1, y: tile.y })]));
    expect(atLevel).toHaveLength(9);
    // A second look reuses the loaded tiles; a point between hexes has no cell.
    expect(await layer.findCell([((tile.x + 0.01) / tileCount) * 360 - 180, centre[1]], level)).toBeUndefined();
    expect(asked.filter((request) => request.z === level)).toHaveLength(9);
  });

  it('says the level it would show at a zoom, coarsened for adhoc filters', async () => {
    network();
    const callbackSet = callbacks();
    const layer = createOccLayer(fakeMap().map, callbackSet.o);
    expect(layer.levelAt(6.5, 0)).toBe(6);
    callbackSet.setFilter({ hasImage: true });
    expect(layer.levelAt(6.5, 0)).toBe(5);
    await settle();
  });

  it('leaves out cells known to be empty, and drops them on redraw', async () => {
    network();
    const map = fakeMap();
    const empty = new Set<string>();
    const options = {
      ...callbacks().o,
      emptyCheck: () => (empty.size ? (hex: { properties: { id: string } }) => empty.has(hex.properties.id) : null),
    };
    const layer = createOccLayer(map.map, options);
    await settle();
    const cell = layer.cells()[0]!;
    const id = (cell.properties as { id: string }).id;
    empty.add(id);
    layer.redraw();
    await settle();
    expect(ids(layer)).not.toContain(id);
    const ring = cell.geometry.coordinates[0]!;
    expect(
      layer.cellAt([
        ring.reduce((sum, vertex) => sum + vertex[0]! / ring.length, 0),
        ring.reduce((sum, vertex) => sum + vertex[1]! / ring.length, 0),
      ]),
    ).toBeUndefined();
  });

  it('skips points off the globe when the whole world is in view', async () => {
    const asked = network();
    const map = fakeMap({ zoom: 0 });
    createOccLayer(map.map, callbacks().o);
    await settle();
    expect(asked.map((tile) => `${tile.z}:${key(tile)}`)).toEqual(['0:0/0']);
  });

  it('keeps the old cells up until the new view has loaded, then tells of only the cells that are new', async () => {
    const held = gate();
    const asked = network((request) => (key(request) === '8/8' ? held.hold(request) : undefined));
    const map = fakeMap();
    const { o } = callbacks();
    const layer = createOccLayer(map.map, o);
    await settle();
    expect(o.onCells).not.toHaveBeenCalled();
    expect(layer.cells()).toEqual([]);
    held.release();
    await settle();
    expect(o.onCells).toHaveBeenCalledOnce();
    const before = new Set(ids(layer));
    o.onMoreCells.mockClear();

    // Pan east by a tile (22.5° at level 4): one more column of tiles, one cell each.
    map.moveTo([22.5, 0]);
    map.fire('moveend');
    await settle();
    expect(o.onCells).toHaveBeenCalledOnce();
    const added = ids(layer).filter((id) => !before.has(id));
    expect(added.length).toBeGreaterThan(0);
    expect(o.onMoreCells.mock.calls.flatMap(([totals]) => totals)).toHaveLength(added.length);
    expect(asked.filter((tile) => tile.z === 4 && key(tile) === '8/8')).toHaveLength(1);
  });

  it('updates a cell whose count changes when a better copy arrives', async () => {
    const held = gate();
    // Centred on tile 8/8: the view is tiles 7–9 each way, the ring 6 and 10.
    // A hex centred in ring tile 10/8 is also in the padding of view tile 9/8, over-counted there.
    network((request) => {
      if (key(request) === '9/8') return mvt([{ ring: hexAt(4196, 2048), total: 60 }]);
      if (key(request) === '10/8') return held.hold(request).then(() => mvt([{ ring: hexAt(100, 2048), total: 20 }]));
      return new ArrayBuffer(0);
    });
    const map = fakeMap({ center: [11.25, -11.18] });
    const { o } = callbacks();
    const layer = createOccLayer(map.map, o);
    await settle();
    expect(o.onCells).toHaveBeenCalledOnce();
    const padded = layer.cells()[0]!.properties as { id: string; total: number; home: boolean };
    expect(padded).toMatchObject({ total: 30, home: false });
    held.release();
    await settle();
    expect(ids(layer)).toEqual([padded.id]);
    expect(layer.cells().map((feature) => (feature.properties as { total: number }).total)).toEqual([10]);
  });

  it('copes with failures: unreachable, throttled, rejected and empty tiles', async () => {
    const asked = network((request) => {
      // The coarser tiles hold records, or the tiles inside them would be known to be empty.
      if (request.z !== 4) return undefined;
      if (key(request) === '8/8') throw new TypeError('offline');
      if (key(request) === '7/8') return new Response(null, { status: 503 });
      if (key(request) === '8/7') return new Response(null, { status: 400 });
      if (key(request) === '7/7') return new Response(null, { status: 404 });
      if (key(request) === '9/8')
        return new Response('Tile is missing the expected layer: occurrence', { status: 400 });
      return new ArrayBuffer(0);
    });
    const map = fakeMap();
    const { o } = callbacks();
    createOccLayer(map.map, o);
    await settle();
    expect(o.onFailed).toHaveBeenCalledOnce();
    expect($gbifStale.get()).toBe(true);
    // The view is not whole while tiles keep failing, so nothing is drawn.
    expect(o.onCells).not.toHaveBeenCalled();
    // Failed tiles are asked for again next time; the empty and missing ones (GBIF's empty-tile 400 too) are kept.
    map.fire('moveend');
    await settle();
    const times = (tileId: string) => asked.filter((tile) => key(tile) === tileId).length;
    expect([times('8/8'), times('7/8'), times('8/7'), times('7/7'), times('9/8'), times('9/9')]).toEqual([
      2, 2, 2, 1, 1, 1,
    ]);
  });

  it.each(['style.load', 'load'])('waits for the map’s style (%s), then plans its first view once', async (ready) => {
    const asked = network();
    const map = fakeMap({ loaded: false });
    const { o } = callbacks();
    createOccLayer(map.map, o);
    await settle();
    expect(asked).toHaveLength(0);
    map.fire(ready);
    await settle();
    expect(asked.length).toBeGreaterThan(0);

    o.onProgress.mockClear();
    map.fire('load');
    map.fire('style.load');
    expect(o.onProgress).not.toHaveBeenCalled();
  });

  it('loads at once on a loaded map whose repaint for the level leaves it busy', async () => {
    const asked = network();
    const mapState = { loaded: true };
    const { o } = callbacks();
    o.onLevel.mockImplementation(() => (mapState.loaded = false));
    createOccLayer(fakeMap(mapState).map, o);
    await settle();
    expect(asked.length).toBeGreaterThan(0);
  });

  it('re-plans during a drag once other tiles are in view, at the level shown', async () => {
    const asked = network(() => new ArrayBuffer(0));
    const now = vi.spyOn(performance, 'now').mockReturnValue(1000);
    const map = fakeMap();
    const { o } = callbacks();
    createOccLayer(map.map, o);
    await settle();
    const count = () => asked.length;
    const start = count();

    map.moveTo([60, 0]);
    map.fire('move');
    await settle();
    const afterFirst = count();
    expect(afterFirst).toBeGreaterThan(start);

    // A nudge that keeps the same tiles in view plans nothing.
    const plans = o.onProgress.mock.calls.length;
    now.mockReturnValue(1060);
    map.moveTo([60.01, 0]);
    map.fire('move');
    await settle();
    expect(o.onProgress.mock.calls.length).toBe(plans);

    // Too soon after the last check.
    now.mockReturnValue(1080);
    map.moveTo([120, 0]);
    map.fire('move');
    await settle();
    expect(count()).toBe(afterFirst);

    map.fire('moveend');
    await settle();
    expect(count()).toBeGreaterThan(afterFirst);
  });

  it('changes level as a zoom passes into another, asking for its view alone until the zoom ends', async () => {
    const asked = network();
    const now = vi.spyOn(performance, 'now').mockReturnValue(1000);
    const map = fakeMap({ zoom: 4 });
    const { o } = callbacks();
    const layer = createOccLayer(map.map, o);
    await settle();
    asked.length = 0;

    // A hair past the edge: not yet, or resting there would flicker.
    map.moveTo([0, 0], 5.01);
    map.fire('move');
    expect(o.onLevel).toHaveBeenLastCalledWith(4);

    now.mockReturnValue(1100);
    map.moveTo([0, 0], 6.1);
    map.fire('move');
    await settle();
    expect(o.onLevel).toHaveBeenLastCalledWith(6);
    const passing = asked.length;
    expect(passing).toBeGreaterThan(0);
    expect(ids(layer).every((id) => id.startsWith('6:'))).toBe(true);

    map.fire('moveend');
    await settle();
    expect(asked.length).toBeGreaterThan(passing);
  });

  it('loads for where a fast zoom out is heading, and settles on the level it ends at', async () => {
    const asked = network();
    const now = vi.spyOn(performance, 'now').mockReturnValue(1000);
    const map = fakeMap({ zoom: 6.8 });
    withStyle(map);
    const { o } = callbacks();
    const onShown = vi.fn();
    createOccLayer(map.map, { ...o, onShown });
    await settle();
    map.fire('render');
    expect(onShown).toHaveBeenCalled();
    onShown.mockClear();
    /** Moves the map to a zoom at a time, in ms. */
    const zoomAt = (zoom: number, time: number) => {
      now.mockReturnValue(time);
      map.moveTo([0, 0], zoom);
      map.fire('move');
    };
    zoomAt(6.8, 2000);
    asked.length = 0;

    // Eight zooms a second: two further out by the time tiles asked for now are drawn.
    zoomAt(6, 2100);
    expect(o.onLevel).toHaveBeenLastCalledWith(4);
    await settle();
    expect(asked.some((tile) => tile.z === 4)).toBe(true);
    expect(asked.some((tile) => tile.z === 5)).toBe(false);

    // Loaded, but too coarse for the view until it gets there.
    map.fire('render');
    expect(onShown).not.toHaveBeenCalled();

    // A pause between a wheel's steps keeps the coarser level; stopping short of it goes back.
    zoomAt(5.9, 2200);
    expect(o.onLevel).toHaveBeenLastCalledWith(4);
    await vi.waitFor(() => expect(o.onLevel).toHaveBeenLastCalledWith(5));
    // A pause at a level that suits the view changes nothing.
    o.onLevel.mockClear();
    zoomAt(5.9, 2300);
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(o.onLevel).not.toHaveBeenCalled();
    map.fire('moveend');
    expect(o.onLevel).not.toHaveBeenCalled();
  });

  it('passes through a level mid-flight only when its view is loaded', async () => {
    const asked = network();
    const now = vi.spyOn(performance, 'now').mockReturnValue(1000);
    const map = fakeMap({ zoom: 5 });
    const { o } = callbacks();
    createOccLayer(map.map, o);
    await settle();
    // The level below is loaded in case of a zoom out; the one below that is not.
    map.map.flyTo({ center: [0, 0], zoom: 5 });
    await settle();
    asked.length = 0;
    map.moveTo([0, 0], 4.5);
    map.fire('move');
    expect(o.onLevel).toHaveBeenLastCalledWith(4);
    now.mockReturnValue(1100);
    map.moveTo([0, 0], 2.5);
    map.fire('move');
    await settle();
    expect(o.onLevel).toHaveBeenLastCalledWith(4);
    expect(asked).toEqual([]);

    map.moveTo([0, 0], 5);
    map.fire('moveend');
    await settle();
    expect(o.onLevel).toHaveBeenLastCalledWith(5);
  });

  it('re-plans at the new level when a zoom ends', async () => {
    const asked = network(() => new ArrayBuffer(0));
    const map = fakeMap();
    const { o } = callbacks();
    createOccLayer(map.map, o);
    await settle();
    map.moveTo([120, 0], 6);
    map.fire('moveend');
    await settle();
    expect(o.onLevel).toHaveBeenLastCalledWith(6);
    // Then the level below, in case of a zoom out.
    expect(asked.some((tile) => tile.z === 6)).toBe(true);
    expect(asked.at(-1)!.z).toBe(5);
  });

  it('drops tiles of the old filters, at the level the new ones need', async () => {
    const held = gate();
    let holdAll = true;
    const asked = network((request) => {
      if (!holdAll) return undefined;
      // One response arrives after its request was cancelled.
      return held.hold(request, { ignoreAbort: key(request) === '4/4' });
    });
    const map = fakeMap({ zoom: 3 });
    const callbackSet = callbacks();
    const layer = createOccLayer(map.map, callbackSet.o);
    await settle();
    const first = [...asked];
    expect(first.every((tile) => tile.z === 3 && !tile.adhoc)).toBe(true);

    holdAll = false;
    // Adhoc tiles at level 3 beat with GBIF's geohash cells: level 2 is used instead.
    callbackSet.setFilter({ hasImage: true });
    await settle();
    expect(first.every((tile) => tile.signal.aborted)).toBe(true);
    expect(callbackSet.o.onLevel).toHaveBeenLastCalledWith(2);
    const next = asked.slice(first.length);
    // Level 2, and the one below in case of a zoom out.
    expect(next[0]!.z).toBe(2);
    expect(next.every((tile) => tile.z <= 2 && tile.adhoc)).toBe(true);
    held.release();
    await settle();
    expect(callbackSet.o.onCells).toHaveBeenCalledOnce();
    expect(ids(layer).every((id) => id.startsWith('2:'))).toBe(true);
  });

  it('drops tiles of the old level once a zoom ends, keeping a flight’s look-ahead', async () => {
    const held = gate();
    let isHolding = true;
    const asked = network((request) => (isHolding ? held.hold(request) : undefined));
    const map = fakeMap({ zoom: 3 });
    const callbackSet = callbacks();
    const layer = createOccLayer(map.map, callbackSet.o);
    await settle();
    const first = [...asked];
    expect(first.every((tile) => tile.z === 3)).toBe(true);

    map.map.flyTo({ center: [0, 0], zoom: 4 });
    await settle();
    map.moveTo([0, 0], 4);
    map.fire('moveend');
    await settle();
    expect(callbackSet.o.onLevel).toHaveBeenLastCalledWith(4);
    expect(first.every((tile) => tile.signal.aborted)).toBe(true);
    const next = asked.slice(first.length);
    expect(next.length).toBeGreaterThan(0);
    expect(next.every((tile) => tile.z === 4 && !tile.signal.aborted)).toBe(true);
    isHolding = false;
    held.release();
    await settle();
    expect(ids(layer).every((id) => id.startsWith('4:'))).toBe(true);
  });

  it('asks for each tile once, however often it is queued', async () => {
    const asked = network(() => new ArrayBuffer(0));
    // Nine tiles in view: eight load at once, the ninth waits its turn.
    const map = fakeMap({ center: [11.25, -11.18] });
    createOccLayer(map.map, callbacks().o);
    // A glide that ends where it starts queues the view's tiles again while they load.
    map.map.easeTo({ center: [11.25, -11.18] });
    await settle();
    const keys = asked.map(key);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('starts loading where a glide or flight will end', async () => {
    const asked = network(() => new ArrayBuffer(0));
    const map = fakeMap();
    const { o } = callbacks();
    const layer = createOccLayer(map.map, o);
    await settle();
    const seen = () => new Set(asked.map((tile) => `${tile.z}:${key(tile)}`));

    // A glide at the same level: the view's tiles shifted by the pan.
    map.map.easeTo({ center: [90, 0] });
    await settle();
    expect(seen()).toContain('4:12/8');
    expect(map.easeTo).toHaveBeenCalledWith({ center: [90, 0] }, undefined);

    // An offset puts the target that far from the middle; a centre can be {lng, lat} or {lon, lat}.
    map.map.easeTo({ center: { lng: -90, lat: 0 }, offset: [256, 0] });
    map.map.easeTo({ offset: { x: 0, y: -256 } } as never);
    map.map.flyTo({ center: { lon: -150, lat: 0 } } as never);
    await settle();
    expect(seen()).toContain('4:1/8');

    // A flight to another level: the tiles around its destination, after the view's.
    map.map.flyTo({ center: [10, 50], zoom: 8 });
    await settle();
    expect(asked.at(-1)!.z).toBe(8);
    expect(map.flyTo).toHaveBeenCalledTimes(2);

    // Once the move ends, those are forgotten.
    map.moveTo([10, 50], 8);
    map.fire('moveend');
    await settle();
    expect(o.onLevel).toHaveBeenLastCalledWith(8);
    layer.destroy();
  });

  it('forgets the oldest tiles past its cache', async () => {
    const asked = network(() => new ArrayBuffer(0));
    const map = fakeMap({ zoom: 8, center: [0, 0] });
    createOccLayer(map.map, callbacks().o);
    await settle();
    const firstTile = key(asked[0]!);
    // Around 25 tiles a view: 30 views well apart pass the 512 kept.
    for (let attempt = 1; attempt <= 30; attempt++) {
      map.moveTo([attempt * 10 - 180, 0]);
      map.fire('moveend');
      await settle();
    }
    map.moveTo([0, 0]);
    map.fire('moveend');
    await settle();
    expect(asked.filter((tile) => tile.z === 8 && key(tile) === firstTile)).toHaveLength(2);
  });

  it('finds cells across the antimeridian, whose vertices run past ±180°', async () => {
    const cellNear = async (tileX: number, px: number, at: number) => {
      network((request) =>
        request.x === tileX && request.y === 8 ? mvt([{ ring: hexAt(px, 1000), total: 2 }]) : new ArrayBuffer(0),
      );
      const map = fakeMap({ center: [179.9, -5] });
      const layer = createOccLayer(map.map, callbacks().o);
      await settle();
      const [cell] = layer.cells();
      const lat = cell!.geometry.coordinates[0]!.reduce((sum, vertex) => sum + vertex[1]!, 0) / 7;
      const hit = layer.cellAt([at, lat]);
      layer.destroy();
      return hit === cell;
    };
    // A hex at the east edge of the last tile reaches past 180°; one at the west edge of the first, past -180°.
    expect(await cellNear(15, 4090, -179.9)).toBe(true);
    expect(await cellNear(0, 6, 179.9)).toBe(true);
  });

  it('cancels what is in flight when the filters change at the same level, and when destroyed', async () => {
    const held = gate();
    const asked = network((request) => held.hold(request));
    const map = fakeMap({ zoom: 3 });
    const callbackSet = callbacks();
    const layer = createOccLayer(map.map, callbackSet.o);
    await settle();
    const first = [...asked];

    // One taxon still uses density tiles, so the level stays and only the filters differ.
    callbackSet.setFilter({ taxonKeys: [1] });
    await settle();
    expect(first.every((tile) => tile.signal.aborted)).toBe(true);
    const second = asked.slice(first.length);
    expect(second.length).toBeGreaterThan(0);
    expect(second.every((tile) => tile.z === 3 && !tile.adhoc)).toBe(true);
    layer.destroy();
    expect(second.every((tile) => tile.signal.aborted)).toBe(true);
  });

  it('starts no queued tile once destroyed', async () => {
    const held = gate();
    const asked = network((request) => held.hold(request));
    const layer = createOccLayer(fakeMap({ zoom: 3 }).map, callbacks().o);
    await settle();
    const before = asked.length;
    expect(before).toBeGreaterThan(0);

    layer.destroy();
    held.release();
    await settle();
    expect(asked).toHaveLength(before);
  });

  it('loads nothing when destroyed before the map has loaded', async () => {
    const asked = network(() => new ArrayBuffer(0));
    const map = fakeMap({ loaded: false });
    createOccLayer(map.map, callbacks().o).destroy();
    map.fire('load');
    await settle();
    expect(asked).toHaveLength(0);
  });

  it('keeps a flight’s look-ahead loading when the move ends at its level', async () => {
    const held = gate();
    let isHolding = true;
    // The zoom 3 tiles hold records: were they empty, the zoom 4 tiles inside them would never be asked for.
    const asked = network((request) => (isHolding && request.z === 4 ? held.hold(request) : undefined));
    const map = fakeMap({ zoom: 3 });
    createOccLayer(map.map, callbacks().o);
    await settle();
    map.map.flyTo({ center: [0, 0], zoom: 4 });
    await settle();
    const lookAhead = asked.filter((tile) => tile.z === 4);
    expect(lookAhead.length).toBeGreaterThan(0);

    map.moveTo([0, 0], 4);
    map.fire('moveend');
    await settle();
    expect(lookAhead.some((tile) => !tile.signal.aborted)).toBe(true);
    isHolding = false;
    held.release();
    await settle();
  });

  it('leaves a tile that will not decode unloaded, and asks for it again', async () => {
    const garbage = new Uint8Array([0xff, 0xff, 0xff, 0xff, 0xff]).buffer;
    const asked = network((request) => (key(request) === '8/8' ? garbage : undefined));
    const map = fakeMap();
    const { o } = callbacks();
    createOccLayer(map.map, o);
    await settle();
    expect(o.onCells).not.toHaveBeenCalled();
    map.fire('moveend');
    await settle();
    expect(asked.filter((tile) => key(tile) === '8/8')).toHaveLength(2);
  });

  it('finds no cell where its tiles fail, and asks for them again next time', async () => {
    const level = 7;
    const point: [number, number] = [120, 40];
    const asked = network((request) => (request.z === level ? new Response(null, { status: 503 }) : undefined));
    const layer = createOccLayer(fakeMap().map, callbacks().o);
    await settle();
    expect(await layer.findCell(point, level)).toBeUndefined();
    await layer.findCell(point, level);
    expect(asked.filter((request) => request.z === level)).toHaveLength(18);
  });

  it("gives each cell its share of a baseline's records, and leaves a tile unloaded without the baseline's", async () => {
    let isBaselineDown = false;
    vi.stubGlobal('fetch', async (url: string) => {
      const isBaseline = new URL(url).searchParams.get('taxonKey') === '212';
      if (isBaseline && isBaselineDown) return new Response(null, { status: 500 });
      // The species has 1 record in the cell (GBIF's hex totals count twice), the baseline 4.
      return new Response(mvt([{ ring: hexAt(2048, 2048), total: isBaseline ? 8 : 2 }]));
    });
    const map = fakeMap();
    const { o } = callbacks({ taxonKey: 5 });
    const layer = createOccLayer(map.map, { ...o, baseline: () => ({ taxonKey: 212 }) });
    await settle();
    const shares = layer.cells().map((feature) => (feature.properties as { share?: number }).share);
    expect(shares.length).toBeGreaterThan(0);
    expect(new Set(shares)).toEqual(new Set([0.25]));

    isBaselineDown = true;
    const unloaded = createOccLayer(fakeMap({ center: [100, 40] }).map, { ...o, baseline: () => ({ taxonKey: 212 }) });
    await settle();
    expect(unloaded.cells()).toHaveLength(0);
  });

  it('loads the view and ring for what the map shows next last, uncounted, and keeps them loading when current', async () => {
    const held = gate();
    const monthOf = (url: string) => new URL(url).searchParams.get('month');
    const asked: { month: string | null; signal: AbortSignal }[] = [];
    let isHolding = true;
    vi.stubGlobal('fetch', async (url: string, requestInit: RequestInit) => {
      if (isWorldTile(url)) return new Response('refused', { status: 400 });
      asked.push({ month: monthOf(url), signal: requestInit.signal! });
      if (isHolding && monthOf(url) === '2')
        return new Response(await held.hold({ signal: requestInit.signal! } as Asked));
      return new Response(mvt([{ ring: hexAt(2048, 2048), total: 2 }]));
    });
    const callbackSet = callbacks({ taxonKey: 5, months: [1] });
    const next = { filter: { taxonKey: 5, months: [2] }, baseline: null };
    createOccLayer(fakeMap().map, { ...callbackSet.o, upcoming: () => [next] });
    await settle();
    const current = asked.filter((request) => request.month === '1');
    const ahead = asked.filter((request) => request.month === '2');
    expect(ahead.length).toBeGreaterThan(0);
    expect(asked.findIndex((request) => request.month === '2')).toBeGreaterThanOrEqual(current.length);
    expect(callbackSet.o.onProgress).toHaveBeenLastCalledWith(current.length, current.length);

    callbackSet.setFilter(next.filter);
    await settle();
    expect(ahead.every((request) => !request.signal.aborted)).toBe(true);
    isHolding = false;
    held.release();
    await settle();
  });

  it('loads the ring for what the map shows next too, so stepping on to it asks for nothing', async () => {
    const months: (string | null)[] = [];
    vi.stubGlobal('fetch', async (url: string) => {
      if (isWorldTile(url)) return new Response('refused', { status: 400 });
      // Only what is shown now also loads the coarser level, in case of a zoom out.
      if (url.includes('/4/')) months.push(new URL(url).searchParams.get('month'));
      return new Response(mvt([{ ring: hexAt(2048, 2048), total: 2 }]));
    });
    const callbackSet = callbacks({ taxonKey: 5, months: [1] });
    const next = { filter: { taxonKey: 5, months: [2] }, baseline: null };
    createOccLayer(fakeMap().map, { ...callbackSet.o, upcoming: () => [next] });
    await settle();
    const count = (month: string) => months.filter((asked) => asked === month).length;
    expect(count('2')).toBe(count('1'));
    months.length = 0;
    callbackSet.setFilter(next.filter);
    await settle();
    expect(count('2')).toBe(0);
  });

  it('lets go of the map when destroyed', async () => {
    const asked = network(() => new ArrayBuffer(0));
    const map = fakeMap();
    const callbackSet = callbacks();
    const layer = createOccLayer(map.map, callbackSet.o);
    await settle();
    const wrapped = map.map.easeTo;
    layer.destroy();
    expect(map.map.easeTo).not.toBe(wrapped);
    const before = asked.length;
    map.map.easeTo({ center: [90, 0] });
    map.map.flyTo({ center: [90, 0] });
    await settle();
    expect(asked).toHaveLength(before);
    expect([map.easeTo, map.flyTo].map((spy) => spy.mock.calls.length)).toEqual([1, 1]);
    expect([map.listening('move'), map.listening('moveend'), callbackSet.listeners.size]).toEqual([0, 0, 0]);
  });

  it('counts a cell on a tile’s edge as its home tile does, or as its neighbour does while that fails', async () => {
    let isFailing = false;
    network((request) => {
      if (key(request) === '8/8') return mvt([{ ring: hexAt(-20, 2048), total: 50 }]);
      if (key(request) !== '7/8') return new ArrayBuffer(0);
      return isFailing ? new Response(null, { status: 503 }) : mvt([{ ring: hexAt(4076, 2048), total: 6 }]);
    });
    // Just inside tile 8/8, on the part of the cell that crosses into it.
    const place: [number, number] = [0.2, -11.18];
    const layer = createOccLayer(fakeMap({ loaded: false }).map, callbacks().o);
    expect(layer.cellAt(place)).toBeUndefined();
    isFailing = true;
    expect((await layer.findCell(place, 4))!.properties.total).toBe(25);
    isFailing = false;
    expect((await layer.findCell(place, 4))!.properties.total).toBe(3);
  });
});

describe('the map’s hex tiles', () => {
  /** A layer whose hexes are on the map, and a way to read the cells of its tiles as MapLibre does. */
  async function shownLayer(options: Partial<Parameters<typeof create>[1]> = {}, filter: TileFilter = {}) {
    const fake = fakeMap();
    const refreshTiles = withStyle(fake);
    const onShown = vi.fn();
    const layer = createOccLayer(fake.map, { ...callbacks(filter).o, onShown, ...options });
    await settle();
    const { url } = layer.tiles()!;
    async function read(place: string) {
      const { data, expires } = await answerHexTile({ url: url.replace('{z}/{x}/{y}', place) });
      const tile = data.byteLength ? new VectorTile(new PbfReader(data)).layers[HEX_TILE_LAYER]! : { length: 0 };
      const cells = Array.from(
        { length: tile.length },
        (_unused, index) => (tile as VectorTile['layers'][string]).feature(index).properties,
      );
      return { cells, isComplete: Date.parse(expires) - Date.now() > 60_000 };
    }
    return { ...fake, layer, onShown, refreshTiles, read };
  }

  it('builds each from the loaded tiles under it, and says once its set is up', async () => {
    network();
    const { fire, onShown, read } = await shownLayer();
    expect(onShown).not.toHaveBeenCalled();
    fire('sourcedata', { sourceId: 'occ-next' });
    expect(onShown).toHaveBeenCalledOnce();
    // Four grid tiles, each with a hex in its middle.
    const { cells, isComplete } = await read('3/4/4');
    expect(cells.map(({ total }) => total)).toEqual([9, 10, 9, 10]);
    expect(isComplete).toBe(true);
    // The far side of the world hasn't loaded, and its rows stop at the pole.
    expect(await read('3/0/0')).toEqual({ cells: [], isComplete: false });
  });

  it('draws nothing from tiles far coarser than the grid', async () => {
    network();
    const { read } = await shownLayer({ heldLevel: () => 6 });
    expect(await read('0/0/0')).toEqual({ cells: [], isComplete: true });
  });

  it('leaves out cells known to be empty', async () => {
    network();
    const emptyCheck = () => (hex: { properties: { total: number } }) => hex.properties.total === 9;
    const { read } = await shownLayer({ emptyCheck });
    for (const place of ['3/4/4', '3/4/4'])
      expect((await read(place)).cells.map(({ total }) => total)).toEqual([10, 10]);
  });

  it('gives each cell its share of the baseline', async () => {
    network();
    const { read } = await shownLayer({ baseline: () => ({ taxonKey: 212 }) }, { taxonKey: 5 });
    expect((await read('3/4/4')).cells.map(({ share }) => share)).toEqual([1, 1, 1, 1]);
  });

  it('forgets a tile the worker has let go, so it is loaded again', async () => {
    const asked = network();
    const { fire, read } = await shownLayer();
    for (let index = 0; index < 1536; index++) storeHexes(`filler ${index}`, [], { x: 0, y: 0 }, 4);
    expect(await read('3/4/4')).toEqual({ cells: [], isComplete: false });
    asked.length = 0;
    fire('moveend');
    await settle();
    expect(asked.map(key)).toContain('8/8');
    expect((await read('3/4/4')).cells).toHaveLength(4);
  });
});
