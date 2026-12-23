/**
 * Keeps the map's occurrence hexes filled for the view: one grid level
 * (see gridLevel), the GBIF tiles covering what is on screen at that level,
 * merged into cells (see occGrid.ts).
 *
 * Loading stays ahead of panning:
 * - the view's tiles load first, then a ring of tiles around them, so a short
 *   pan lands on cells already drawn;
 * - while you drag, the view is re-planned every MOVE_EVERY_MS rather than
 *   once you let go;
 * - an inertia glide or a flight (easeTo/flyTo) starts loading where it will
 *   end as soon as it starts.
 * - filters the map will show next (Migration's coming months) load the view's
 *   tiles last, so playing finds each month waiting.
 * Tiles are decoded off the main thread (hexDecoder.ts). The ring's cells are
 * drawn too, a frame after a new set, so a pan reveals cells already on the map,
 * and drawn tiles linger a little past the ring, so panning back resends nothing.
 * Cells arriving for the view are passed on as changes (onChanges); a new
 * level or new filters swap the whole set once its view is loaded (onCells),
 * so the old hexes stay up until then.
 */
import type { EaseToOptions, FlyToOptions, LngLatLike, Map as MlMap, PointLike } from 'maplibre-gl';
import {
  $gbifStale,
  countRequest,
  hexTileUrl,
  isEmptyTile,
  needsAdhoc,
  occurrenceTileTemplate,
  type TileFilter,
} from '~/lib/gbif';
import { decodeOffThread } from './hexDecoder';
import {
  adhocLevel,
  gridLevel,
  HEX_PER_TILE,
  MAX_LEVEL,
  mergeHexes,
  ringAround,
  shiftTiles,
  tileAt,
  tileCoordinateKey,
  tileDistance,
  tilePoints,
  tilesFor,
  type Hex,
  type LngLat,
  type TileId,
} from './occGrid';
import { viewOf, type MapView } from './screen';
import {
  mayHoldRecords,
  recordedCells,
  WORLD_CELLS_ACROSS,
  WORLD_CHECK_MIN_LEVEL,
  type RecordedCells,
} from './worldCells';

/** The zoom-0 tile covering the whole world. */
const WORLD_TILE: TileId = { x: 0, y: 0 };
/** Decoded tiles kept for panning back (the cells of a few screens). */
const CACHE_TILES = 512;
/** Tile requests in flight at once. */
const CONCURRENCY = 8;
/**
 * How often a drag or glide checks which tiles are in view. Cheap (sampling the
 * view); the costly re-plan and draw only follow when the tiles change.
 */
const MOVE_EVERY_MS = 50;
/**
 * Screen points sampled per side to find the tiles in view. A tile is at
 * least 512 px wide at the centre; at the globe's edge it narrows, so sample
 * densely (every ~64 px on a 1000 px map).
 */
const SAMPLES = 17;
/**
 * Drawn tiles stay drawn while within this many tiles of the view, though
 * past the ring: a pan back, or a fling that overshoots the ring, then finds
 * them still on the map instead of sending their cells to MapLibre again.
 */
const LINGER_TILES = 2;
/**
 * New or changed cells sent to MapLibre per frame; the rest follow next frame.
 * Copying cells to its worker blocks the main thread (about 1 ms per 400
 * cells on a fast laptop), so a burst of tiles would otherwise drop frames.
 */
const MAX_CELLS_PER_FRAME = 500;

/** Handle on the occurrence hexes the layer keeps loaded for a map. */
export interface OccLayer {
  /** The cells on the map now, for the `occ` source. */
  collection(): GeoJSON.FeatureCollection<GeoJSON.Polygon>;
  /** The cell containing a point, if any. */
  cellAt(point: LngLat): Hex | undefined;
  /** The cell containing a point at any grid level, wherever it is, loading its tile and the ring around it. */
  findCell(point: LngLat, level: number): Promise<Hex | undefined>;
  /** The grid level the layer would show at this zoom and centre latitude, under the current filters. */
  levelAt(zoom: number, lat: number): number;
  /** The tiles in view at a grid level, the layer's own when left out. */
  viewTiles(level?: number): TileId[];
  /** Draw again, e.g. after `isEmpty` learns of more empty cells. */
  redraw(): void;
  /** Stop loading and restore the map's methods the layer wrapped. */
  destroy(): void;
}

/** The records a tile shows: the filter, and the baseline each cell is compared with (null for plain counts). */
export interface TileSource {
  filter: TileFilter;
  baseline: TileFilter | null;
}

/** What the layer reads from the app and how it reports back. */
export interface OccLayerOptions {
  filter: () => TileFilter;
  /** A whole new set of cells to draw (new level or filters). */
  onCells: (cells: GeoJSON.FeatureCollection<GeoJSON.Polygon>) => void;
  /** Cells to add to the drawn set, and ids to take out (a changed cell is in both). */
  onChanges: (add: Hex[], remove: string[]) => void;
  /** The grid level changed (zooming). */
  onLevel: (level: number) => void;
  /** Tiles being loaded (view, ring and look-ahead): done of total. */
  onProgress: (done: number, total: number) => void;
  /** A grid level to draw whatever the view; undefined follows the view. */
  heldLevel?: () => number | undefined;
  /** The latitude the grid level follows wherever the map is centred (a flat map's); left out, the map's own. */
  latitude?: number;
  /** Grid levels finer than the view would pick (the share card's small map, so it shows more hexes). */
  finerLevels?: number;
  /** The layer's hexes aren't shown (Spread draws its own cells): it loads nothing until they are. */
  isIdle?: () => boolean;
  /** Cells to leave out, e.g. ones whose exact count is known to be 0. */
  isEmpty?: (hex: Hex) => boolean;
  /** GBIF could not be reached at all. */
  onFailed: () => void;
  /** Subscribe to filter changes (the baseline's too); returns an unsubscribe. */
  listenFilter: (onChange: () => void) => () => void;
  /**
   * Records to compare each cell with, such as all birds for a bird: each cell then also carries its `share` of the
   * baseline's records in the same cell. Null for plain counts.
   */
  baseline?: () => TileFilter | null;
  /**
   * What the map is likely to show next, such as Migration's coming months: their view tiles load after everything
   * else, without counting towards `onProgress`.
   */
  upcoming?: () => TileSource[];
  /** Decoded tiles shared with other layers showing the same records, so none of them fetches a tile twice. */
  tileCache?: Map<string, Hex[]>;
  /** The map never moves (the share image's hidden map): no ring of tiles is loaded around the view. */
  isStill?: boolean;
}

/** Latitude in Mercator y (clamped short of the poles, where it diverges). */
const mercY = (lat: number) => Math.log(Math.tan(Math.PI / 4 + (Math.max(-85, Math.min(85, lat)) * Math.PI) / 360));

/** Point in polygon, in Mercator (the map draws cell edges straight there). */
function inside([lng, lat]: LngLat, ring: GeoJSON.Position[]): boolean {
  const py = mercY(lat);
  let hit = false;
  for (let index = 0, previous = ring.length - 1; index < ring.length; previous = index++) {
    const [currentLng, currentLat] = ring[index] as [number, number];
    const [previousLng, previousLat] = ring[previous] as [number, number];
    const currentMercY = mercY(currentLat);
    const previousMercY = mercY(previousLat);
    if (
      currentMercY > py !== previousMercY > py &&
      lng < ((previousLng - currentLng) * (py - currentMercY)) / (previousMercY - currentMercY) + currentLng
    )
      hit = !hit;
  }
  return hit;
}

/** A ring's bounding box in degrees (Mercator keeps latitude order, so it bounds the Mercator shape too). */
function boxOf(ring: GeoJSON.Position[]) {
  const box = { west: Infinity, east: -Infinity, south: Infinity, north: -Infinity };
  for (const [lng, lat] of ring as LngLat[]) {
    box.west = Math.min(box.west, lng);
    box.east = Math.max(box.east, lng);
    box.south = Math.min(box.south, lat);
    box.north = Math.max(box.north, lat);
  }
  return box;
}

/** The cell containing a point, if any. */
function cellIn(cells: Iterable<Hex>, [lng, lat]: LngLat): Hex | undefined {
  // Called on every mouse move over thousands of cells: the box test skips nearly all of them.
  for (const cell of cells) {
    const ring = cell.geometry.coordinates[0]!;
    const box = boxOf(ring);
    if (lat < box.south || lat > box.north) continue;
    // Cells by the antimeridian keep their vertices unwrapped (past ±180).
    const hit = [lng, lng + 360, lng - 360].some(
      (shifted) => shifted >= box.west && shifted <= box.east && inside([shifted, lat], ring),
    );
    if (hit) return cell;
  }
  return undefined;
}

/** Normalises MapLibre's accepted coordinate shapes to [lng, lat]. */
function toLngLat(coord: LngLatLike): LngLat {
  if (Array.isArray(coord)) return [coord[0], coord[1]];
  return 'lng' in coord ? [coord.lng, coord.lat] : [coord.lon, coord.lat];
}

/** One tile to fetch: which records and grid level it belongs to, and its cache key. */
interface Job {
  key: string;
  /** Which records (see `#filterKey`). */
  filterId: string;
  tile: TileId;
  level: number;
  source: TileSource;
}

/** Cache key of a tile for a filter and grid level. */
const tileKey = (filterId: string, level: number, tile: TileId) => `${filterId}|${level}|${tile.x}/${tile.y}`;

/** The pixel offset of an easeTo/flyTo `offset` option, which MapLibre accepts as a point or a pair. */
function offsetPixels(offset: PointLike): [number, number] {
  return Array.isArray(offset) ? [offset[0], offset[1]] : [(offset as { x: number }).x, (offset as { y: number }).y];
}

/** Cells with their share of the baseline's records in the same cell (a cell the baseline lacks counts as all). */
export function withShares(hexes: Hex[], baselineHexes: Hex[]): Hex[] {
  const baselineTotals = new Map(baselineHexes.map((hex) => [hex.properties.id, hex.properties.total]));
  return hexes.map((hex) => {
    const baselineTotal = baselineTotals.get(hex.properties.id) ?? hex.properties.total;
    const share = baselineTotal > 0 ? Math.min(1, hex.properties.total / baselineTotal) : 1;
    return { ...hex, properties: { ...hex.properties, share } };
  });
}

/** A tile fetch under way. */
interface InflightFetch {
  level: number;
  filterId: string;
  controller: AbortController;
}

/** Loads GBIF hex tiles for a map and keeps the drawn cells in step with the view; see the file comment. */
class OccLayerController {
  readonly #map: MlMap;
  readonly #options: OccLayerOptions;
  #level: number;
  readonly #cache: Map<string, Hex[]>;
  /** Where each filter's records are, from its world tile, by the world tile's cache key. */
  readonly #worldCells = new Map<string, RecordedCells>();
  /** World tiles asked for, loaded or not, so each is asked for once. */
  readonly #worldAsked = new Set<string>();
  /** Stops the world tiles' loads when the layer is destroyed. */
  readonly #worldLoads = new AbortController();
  /** Fetches under way, by cache key, each with its level, filter key and a way to cancel it. */
  readonly #inflight = new Map<string, InflightFetch>();
  #filterShown = '';
  /** What the view wants: its tiles, the ring around them, at a filter and level. */
  #want: { filter: string; level: number; view: TileId[]; ring: TileId[] };
  /** What is drawn: cells from tiles of this filter and level. */
  #shown = { filter: '', level: -1 };
  #cells = new Map<string, Hex>();
  /** The tiles whose cells are drawn. */
  #drawnTiles: TileId[] = [];
  #high: Job[] = [];
  #low: Job[] = [];
  /** Tiles where the current glide or flight ends: loaded with the view (same level) or after it, until the move ends. */
  #ahead: Job[] = [];
  #later: Job[] = [];
  #running = 0;
  #progress = { done: 0, total: 0, keys: new Set<string>() };
  #isDrawQueued = false;
  /** The cells a burst is still being sent from, a frame's share at a time; null once sent, or out of date. */
  #unsentCells: Map<string, Hex> | null = null;
  #lastMoveAt = 0;
  readonly #easeTo: MlMap['easeTo'];
  readonly #flyTo: MlMap['flyTo'];
  readonly #stopListeningToFilter: () => void;

  constructor(map: MlMap, options: OccLayerOptions) {
    this.#map = map;
    this.#options = options;
    this.#cache = options.tileCache ?? new Map();
    this.#level = this.#levelFor(map.getZoom(), map.getCenter().lat);
    this.#want = { filter: '', level: this.#level, view: [], ring: [] };
    // Asked before onLevel, whose repaint makes a loaded map say it isn't; 'load' never fires again.
    const isLoaded = map.loaded();
    options.onLevel(this.#level);

    this.#easeTo = map.easeTo.bind(map);
    this.#flyTo = map.flyTo.bind(map);
    map.easeTo = ((easeOptions: EaseToOptions & { offset?: PointLike }, data?: unknown) => {
      this.#lookAhead(easeOptions);
      return this.#easeTo(easeOptions, data);
    }) as MlMap['easeTo'];
    map.flyTo = ((flyOptions: FlyToOptions, data?: unknown) => {
      this.#lookAhead(flyOptions);
      return this.#flyTo(flyOptions, data);
    }) as MlMap['flyTo'];

    map.on('move', this.#onMove);
    map.on('moveend', this.#onMoveEnd);
    // A filter can switch between density and adhoc tiles, which can change the level.
    this.#stopListeningToFilter = options.listenFilter(this.#onMoveEnd);
    if (isLoaded) this.#planView();
    else this.#planOnceReady();
  }

  #size() {
    const canvas = this.#map.getCanvas();
    return [canvas.clientWidth, canvas.clientHeight] as const;
  }

  levelAt(zoom: number, lat: number) {
    const viewLevel = gridLevel(zoom, this.#options.latitude ?? lat, ...this.#size());
    const hexLevel = Math.min(MAX_LEVEL, viewLevel + (this.#options.finerLevels ?? 0));
    return needsAdhoc(this.#options.filter()) ? adhocLevel(hexLevel) : hexLevel;
  }

  /** The grid level to draw at this zoom and latitude: the one held, or the view's. */
  #levelFor(zoom: number, lat: number) {
    return this.#options.heldLevel?.() ?? this.levelAt(zoom, lat);
  }

  /** The records the map shows now. */
  #currentSource(): TileSource {
    return { filter: this.#options.filter(), baseline: this.#options.baseline?.() ?? null };
  }

  /** Which hexes: the filters, and the baseline they're compared with (the tile paths and queries, whichever host). */
  #filterKey({ filter, baseline }: TileSource = this.#currentSource()) {
    const keyOf = (tileFilter: TileFilter) =>
      occurrenceTileTemplate(tileFilter, { hexPerTile: HEX_PER_TILE }, 'mvt').split('/v2/map/')[1]!;
    return baseline ? `${keyOf(filter)}|${keyOf(baseline)}` : keyOf(filter);
  }

  /** Fetch jobs for these tiles at a level, of the records shown now unless told otherwise. */
  #jobs(tiles: TileId[], level: number, source = this.#currentSource()): Job[] {
    const filterId = this.#filterKey(source);
    return tiles.map((tile) => ({ key: tileKey(filterId, level, tile), filterId, tile, level, source }));
  }

  /** Points across the view, centre first, skipping any off the globe. */
  #viewPoints(shown: MapView): LngLat[] {
    const map = this.#map;
    const [width, height] = this.#size();
    const points: LngLat[] = [[map.getCenter().lng, map.getCenter().lat]];
    for (let column = 0; column < SAMPLES; column++) {
      for (let row = 0; row < SAMPLES; row++) {
        const place = shown.placeAt((width * column) / (SAMPLES - 1), (height * row) / (SAMPLES - 1));
        if (place) points.push(place);
      }
    }
    return points;
  }

  /**
   * The tiles in view at a grid level, the layer's own unless asked for another
   * (Spread's). Sampling the screen misses tiles squeezed into a few pixels
   * (past a pole, at the globe's edge), so neighbours of the sampled tiles are
   * tested directly, ring by ring, until none more are on screen. Each ring
   * grows only from the tiles the last one found.
   */
  viewTiles(level = this.#level): TileId[] {
    const shown = viewOf(this.#map);
    const view = tilesFor(this.#viewPoints(shown), level);
    const tested = new Set(view.map(tileCoordinateKey));
    let found = view;
    while (found.length) {
      const untested = ringAround(found, level).filter((tile) => !tested.has(tileCoordinateKey(tile)));
      for (const tile of untested) tested.add(tileCoordinateKey(tile));
      found = untested.filter((tile) => tilePoints(tile, level).some(shown.isOnScreen));
      view.push(...found);
    }
    return view;
  }

  /** A tile's cells, each with its share of the baseline's records when there is a baseline. */
  async #fetchTile({ tile, level, source }: Job, signal: AbortSignal): Promise<Hex[] | undefined> {
    const { baseline } = source;
    const [hexes, baselineHexes] = await Promise.all([
      this.#fetchHexes(source.filter, tile, level, signal),
      baseline ? this.#fetchHexes(baseline, tile, level, signal) : undefined,
    ]);
    if (!hexes || !baseline) return hexes;
    // Without the baseline's tile there's nothing to divide by: left unloaded, asked for again next plan.
    if (!baselineHexes) return undefined;
    return withShares(hexes, baselineHexes);
  }

  async #fetchHexes(
    filter: TileFilter,
    tile: TileId,
    level: number,
    signal: AbortSignal,
    hexPerTile = HEX_PER_TILE,
  ): Promise<Hex[] | undefined> {
    const url = hexTileUrl(filter, hexPerTile, level, tile);
    countRequest('tile');
    let response: Response;
    try {
      response = await fetch(url, { signal });
    } catch {
      if (signal.aborted) return undefined;
      this.#options.onFailed();
      return undefined;
    }
    if (await isEmptyTile(response)) return [];
    if (!response.ok) {
      if (response.status === 429 || response.status >= 500) $gbifStale.set(true);
      return undefined;
    }
    try {
      return await decodeOffThread(await response.arrayBuffer(), tile, level);
    } catch {
      // Cancelled mid-body (a zoom or new filters), or a tile that would not decode: left unloaded, asked for again next plan.
      return undefined;
    }
  }

  /**
   * The loaded cells of these tiles, less any known to be empty. The ring is
   * always merged in for its home counts, and its own cells left out unless
   * its tiles were asked for.
   */
  #cellsOf(tiles: TileId[]): Map<string, Hex> {
    const { filter, level, ring } = this.#want;
    const hexesOf = (tile: TileId) => this.#cache.get(tileKey(filter, level, tile)) ?? [];
    const asked = new Set(tiles.map(tileCoordinateKey));
    const countsOnly = ring.filter((tile) => !asked.has(tileCoordinateKey(tile)));
    const merged = mergeHexes([...tiles, ...countsOnly].map(hexesOf));
    if (countsOnly.length) {
      const drawnIds = new Set(tiles.flatMap(hexesOf).map((hex) => hex.properties.id));
      for (const id of merged.keys()) if (!drawnIds.has(id)) merged.delete(id);
    }
    const { isEmpty } = this.#options;
    if (isEmpty) for (const [id, hex] of merged) if (isEmpty(hex)) merged.delete(id);
    return merged;
  }

  /** Drawn tiles past the ring that are still loaded and within LINGER_TILES of the view. */
  #lingeringTiles(): TileId[] {
    const { filter, level, view, ring } = this.#want;
    const wanted = new Set([...view, ...ring].map(tileCoordinateKey));
    return this.#drawnTiles.filter(
      (tile) =>
        !wanted.has(tileCoordinateKey(tile)) &&
        this.#cache.has(tileKey(filter, level, tile)) &&
        view.some((viewTile) => tileDistance(tile, viewTile, level) <= LINGER_TILES),
    );
  }

  /**
   * Draw what is loaded for the view: a whole new set (new level or filters),
   * or the changes since last time.
   */
  #draw() {
    const { filter, level } = this.#want;
    if (this.#shown.filter !== filter || this.#shown.level !== level) this.#drawNewSet();
    else this.#drawChanges();
  }

  /**
   * A new set is the view alone, since sending the ring as well roughly
   * triples the copy to MapLibre's worker that stalls a frame on a new level.
   * It waits until its view is whole, so the old hexes stay up until then.
   */
  #drawNewSet() {
    const { filter, level, view } = this.#want;
    if (!view.every((tile) => this.#cache.has(tileKey(filter, level, tile)))) return;
    this.#shown = { filter, level };
    this.#drawnTiles = view;
    this.#cells = this.#cellsOf(view);
    this.#options.onCells(this.collection());
    // The ring follows as changes, next frame.
    this.#drawSoon();
  }

  /**
   * Changes add the ring, so a pan reveals cells already drawn. Removals all
   * go at once (only ids); new and changed cells go up to MAX_CELLS_PER_FRAME
   * at a time, view first, from one merge of the tiles unless they change
   * meanwhile.
   */
  #drawChanges() {
    const wanted = this.#unsentCells ?? this.#wantedCells();
    this.#unsentCells = null;
    const remove = [...this.#cells.keys()].filter((id) => !wanted.has(id));
    for (const id of remove) this.#cells.delete(id);
    const add: Hex[] = [];
    for (const [id, hex] of wanted) {
      const had = this.#cells.get(id);
      if (had?.properties.total === hex.properties.total) continue;
      if (add.length === MAX_CELLS_PER_FRAME) {
        this.#unsentCells = wanted;
        this.#drawSoon();
        break;
      }
      if (had) remove.push(id);
      add.push(hex);
      this.#cells.set(id, hex);
    }
    if (add.length || remove.length) this.#options.onChanges(add, remove);
  }

  /** The cells to draw for the view: its tiles', the ring's and those lingering past it. */
  #wantedCells(): Map<string, Hex> {
    const { view, ring } = this.#want;
    this.#drawnTiles = [...view, ...ring, ...this.#lingeringTiles()];
    return this.#cellsOf(this.#drawnTiles);
  }

  /** Arrivals are drawn once a frame, so a burst becomes one change. */
  #drawSoon() {
    if (this.#isDrawQueued) return;
    this.#isDrawQueued = true;
    requestAnimationFrame(() => {
      this.#isDrawQueued = false;
      this.#draw();
    });
  }

  /** Starts queued fetches, view tiles first, up to the concurrency limit. */
  #pump() {
    while (this.#running < CONCURRENCY) {
      const job = this.#high.shift() ?? this.#low.shift();
      if (!job) return;
      if (this.#cache.has(job.key) || this.#inflight.has(job.key)) continue;
      this.#startJob(job);
    }
  }

  #startJob(job: Job) {
    this.#running++;
    const controller = new AbortController();
    this.#inflight.set(job.key, { level: job.level, filterId: job.filterId, controller });
    const { signal } = controller;
    void this.#fetchTile(job, signal).then((hexes) => {
      this.#running--;
      if (this.#inflight.get(job.key)?.controller === controller) this.#inflight.delete(job.key);
      if (hexes && !signal.aborted) this.#remember(job.key, hexes);
      // Queued before progress is reported, so a listener's own next frame finds these cells drawn.
      this.#drawSoon();
      if (this.#progress.keys.has(job.key)) {
        this.#progress.done++;
        this.#options.onProgress(this.#progress.done, this.#progress.total);
      }
      this.#pump();
    });
  }

  /** Cancels the fetches under way that `isUnwanted` picks; they no longer count as in flight, so they can be asked again. */
  #cancel(isUnwanted: (inflight: InflightFetch) => boolean) {
    for (const [key, inflight] of this.#inflight) {
      if (!isUnwanted(inflight)) continue;
      inflight.controller.abort();
      this.#inflight.delete(key);
    }
  }

  /** Drops every load, queued or under way, and reports nothing loading. */
  #stopLoading() {
    this.#cancel(() => true);
    this.#high = [];
    this.#low = [];
    this.#progress = { done: 0, total: 0, keys: new Set() };
    this.#options.onProgress(0, 0);
  }

  /**
   * Notes as empty, without asking GBIF, each tile that can hold no records: one inside a coarser tile of the same
   * records that came back empty (a tile and its padding lie within any coarser tile's and its padding), or one the
   * records' world tile shows none near.
   */
  #noteKnownEmpty(jobs: Job[]) {
    for (const job of jobs) {
      if (this.#cache.has(job.key)) continue;
      if (this.#isInsideEmptyTile(job) || this.#isFarFromRecords(job)) this.#remember(job.key, []);
    }
  }

  /** Whether the records' world tile, once in, shows none near the job's tile; asks for the world tile if not yet. */
  #isFarFromRecords({ level, tile, source }: Job): boolean {
    // Ad hoc world tiles snap records to geohash cells hundreds of km wide, so they would skip tiles that hold records.
    if (level < WORLD_CHECK_MIN_LEVEL || needsAdhoc(source.filter)) return false;
    const cells = this.#recordedCells(source.filter);
    return cells !== undefined && !mayHoldRecords(cells, level, tile);
  }

  /** The world cells holding the records; undefined while their world tile loads, or if it failed. */
  #recordedCells(filter: TileFilter): RecordedCells | undefined {
    const worldKey = `${this.#filterKey({ filter, baseline: null })}|world`;
    const known = this.#worldCells.get(worldKey);
    if (known) return known;
    // Another layer sharing the tile cache (the share card's) may have loaded it.
    const worldHexes = this.#cache.get(worldKey);
    if (worldHexes) {
      const cells = recordedCells(worldHexes);
      this.#worldCells.set(worldKey, cells);
      return cells;
    }
    if (!this.#worldAsked.has(worldKey)) void this.#loadWorldTile(worldKey, filter);
    this.#worldAsked.add(worldKey);
    return undefined;
  }

  /** Loads the records' world tile, then plans the view again without the tiles it shows are empty. */
  async #loadWorldTile(worldKey: string, filter: TileFilter) {
    const signal = this.#worldLoads.signal;
    const worldHexes = await this.#fetchHexes(filter, WORLD_TILE, 0, signal, WORLD_CELLS_ACROSS);
    // Failed or stopped: every tile is asked for, as before, and the world tile isn't asked for again.
    if (!worldHexes || signal.aborted) return;
    this.#remember(worldKey, worldHexes);
    this.#planView();
  }

  /** Whether a coarser tile of the job's records, already loaded, came back empty. */
  #isInsideEmptyTile({ filterId, level, tile }: Job): boolean {
    for (let coarser = level - 1; coarser >= 0; coarser--) {
      const shift = level - coarser;
      const ancestor = { x: tile.x >> shift, y: tile.y >> shift };
      if (this.#cache.get(tileKey(filterId, coarser, ancestor))?.length === 0) return true;
    }
    return false;
  }

  /** Keeps a decoded tile, dropping the oldest beyond the cache size. */
  #remember(key: string, hexes: Hex[]) {
    this.#cache.set(key, hexes);
    this.#unsentCells = null;
    if (this.#cache.size > CACHE_TILES) this.#cache.delete(this.#cache.keys().next().value!);
  }

  /**
   * Plan loading for these view tiles (and where a glide or flight will end):
   * they go first, then the ring around the view, then the view for what the
   * map shows next. Queued jobs not started yet are replaced, so a fast drag
   * does not wait behind tiles it has left.
   */
  #plan(view: TileId[]) {
    if (this.#options.isIdle?.()) {
      this.#stopLoading();
      return;
    }
    const filterId = this.#filterKey();
    const upcoming = this.#options.upcoming?.() ?? [];
    if (filterId !== this.#filterShown) {
      // New filters: only what the map shows now or next is still wanted (Migration's next month, loaded ahead).
      const wanted = new Set([filterId, ...upcoming.map((source) => this.#filterKey(source))]);
      this.#cancel((inflight) => !wanted.has(inflight.filterId));
      this.#filterShown = filterId;
    }
    const level = this.#level;
    const ring = this.#options.isStill ? [] : ringAround(view, level);
    this.#want = { filter: filterId, level, view, ring };
    this.#unsentCells = null;
    const missing = (queue: Job[]) => queue.filter((job) => !this.#cache.has(job.key) && !this.#inflight.has(job.key));
    const first = [...this.#jobs(view, level), ...this.#ahead];
    const second = [...this.#jobs(ring, level), ...this.#later];
    // The ring too, so stepping to the next month asks for nothing; it would load that ring once there anyway.
    const loadAhead = [
      ...upcoming.flatMap((source) => this.#jobs(view, level, source)),
      ...upcoming.flatMap((source) => this.#jobs(ring, level, source)),
    ];
    this.#noteKnownEmpty([...first, ...second, ...loadAhead]);
    this.#high = missing(first);
    this.#low = missing([...second, ...loadAhead]);
    // Every tile this plan fetches (or is still fetching), so the count matches what is loading.
    const keys = new Set([...first, ...second].filter((job) => !this.#cache.has(job.key)).map((job) => job.key));
    this.#progress = { done: 0, total: keys.size, keys };
    this.#options.onProgress(0, this.#progress.total);
    this.#drawSoon();
    this.#pump();
  }

  #planView() {
    this.#plan(this.viewTiles());
  }

  /** While dragging: re-plan once other tiles come into view, at the level shown (zooming changes it at moveend). */
  readonly #onMove = () => {
    const now = performance.now();
    if (now - this.#lastMoveAt < MOVE_EVERY_MS) return;
    this.#lastMoveAt = now;
    const map = this.#map;
    if (this.#levelFor(map.getZoom(), map.getCenter().lat) !== this.#level) return;
    const view = this.viewTiles();
    const shown = new Set(this.#want.view.map(tileCoordinateKey));
    const isSameView = view.length === shown.size && view.every((tile) => shown.has(tileCoordinateKey(tile)));
    if (!isSameView) this.#plan(view);
  };

  /**
   * Plans the first view as soon as the style is in, rather than waiting for the basemap's own tiles too ('load').
   * A map whose style was already in only has 'load' to come.
   */
  #planOnceReady() {
    this.#map.once('style.load', this.#onReady);
    this.#map.once('load', this.#onReady);
  }

  readonly #onReady = () => {
    this.#stopWaiting();
    this.#planView();
  };

  #stopWaiting() {
    this.#map.off('style.load', this.#onReady);
    this.#map.off('load', this.#onReady);
  }

  readonly #onMoveEnd = () => {
    this.#ahead = [];
    this.#later = [];
    const map = this.#map;
    const next = this.#levelFor(map.getZoom(), map.getCenter().lat);
    if (next !== this.#level) {
      // Old-level tiles would hold the fetch slots the new view needs; a flight's look-ahead is at the new level, so it stays.
      this.#cancel((inflight) => inflight.level !== next);
      this.#level = next;
      this.#options.onLevel(next);
    }
    this.#planView();
  };

  /** Where an easeTo/flyTo ends up, as [lng, lat]. */
  #destinationOf(moveOptions: EaseToOptions | FlyToOptions): LngLat {
    const map = this.#map;
    const centre = toLngLat(moveOptions.center ?? map.getCenter());
    if (!moveOptions.offset) return centre;
    // Offset: the target centre ends up that far from the middle of the view.
    const [offsetX, offsetY] = offsetPixels(moveOptions.offset);
    const point = map.project(centre);
    const position = map.unproject([point.x - offsetX, point.y - offsetY]);
    return [position.lng, position.lat];
  }

  /**
   * An inertia glide or flight is starting: load where it will end. At the
   * same level that is the view's tiles moved by the pan; at another level,
   * the tiles around the destination.
   */
  #lookAhead(moveOptions: EaseToOptions | FlyToOptions) {
    const map = this.#map;
    const target = this.#destinationOf(moveOptions);
    const level = this.#levelFor(moveOptions.zoom ?? map.getZoom(), target[1]);
    if (level === this.#level) {
      const from = tileAt([map.getCenter().lng, map.getCenter().lat], level);
      const to = tileAt(target, level);
      this.#ahead = this.#jobs(shiftTiles(this.#want.view, to.x - from.x, to.y - from.y, level), level);
    } else {
      const around = [tileAt(target, level)];
      this.#later = this.#jobs([...around, ...ringAround(around, level)], level);
    }
    this.#plan(this.#want.view);
  }

  collection(): GeoJSON.FeatureCollection<GeoJSON.Polygon> {
    return { type: 'FeatureCollection', features: [...this.#cells.values()] };
  }

  cellAt(point: LngLat): Hex | undefined {
    return cellIn(this.#cells.values(), point);
  }

  async findCell(point: LngLat, level: number): Promise<Hex | undefined> {
    const centre = tileAt(point, level);
    // Its neighbours too, so a cell split across a tile edge is merged whole.
    const jobs = this.#jobs([centre, ...ringAround([centre], level)], level);
    const loaded = await Promise.all(jobs.map((job) => this.#loadTile(job)));
    return cellIn(mergeHexes(loaded).values(), point);
  }

  /** A tile's hexes from the cache, or fetched outside the view's queue (none if it fails). */
  async #loadTile(job: Job): Promise<Hex[]> {
    const cached = this.#cache.get(job.key);
    if (cached) return cached;
    const hexes = await this.#fetchTile(job, new AbortController().signal);
    if (hexes) this.#remember(job.key, hexes);
    return hexes ?? [];
  }

  redraw() {
    this.#unsentCells = null;
    this.#drawSoon();
  }

  destroy() {
    // Emptied first, or each cancelled fetch would start the next one queued.
    this.#high = [];
    this.#low = [];
    this.#cancel(() => true);
    this.#worldLoads.abort();
    this.#map.easeTo = this.#easeTo;
    this.#map.flyTo = this.#flyTo;
    this.#stopWaiting();
    this.#map.off('move', this.#onMove);
    this.#map.off('moveend', this.#onMoveEnd);
    this.#stopListeningToFilter();
  }
}

/**
 * Starts keeping the map's occurrence hexes loaded for its view.
 * @param map The MapLibre map; its easeTo and flyTo are wrapped until `destroy()`.
 * @param options Filter, callbacks for drawing and progress.
 * @returns A handle for reading and redrawing the cells and for stopping.
 */
export function createOccLayer(map: MlMap, options: OccLayerOptions): OccLayer {
  const layer = new OccLayerController(map, options);
  return {
    collection: () => layer.collection(),
    cellAt: (point) => layer.cellAt(point),
    findCell: (point, level) => layer.findCell(point, level),
    levelAt: (zoom, lat) => layer.levelAt(zoom, lat),
    viewTiles: (level) => layer.viewTiles(level),
    redraw: () => layer.redraw(),
    destroy: () => layer.destroy(),
  };
}
