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
 *   end as soon as it starts;
 * - the next coarser level loads around the view last of all, and zooming swaps
 *   levels on the way rather than once it ends, so zooming out never bares the
 *   globe around the old level's cells;
 * - filters the map will show next (Migration's coming months) load the view's
 *   tiles last, so playing finds each month waiting.
 * Tiles are decoded off the main thread (hexDecoder.ts) and drawn from there
 * (hexSource.ts), so the map takes any loaded tile as it comes into view. A
 * new level or new filters swap the whole set once its view is loaded, so the
 * old hexes stay up until then.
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
import { decodeTile, encodeOffThread, decodeWorldTile } from './hexDecoder';
import { HexSource, type BuiltTile, type HexSet } from './hexSource';
import { HexTile } from './hexTile';
import type { TilePart } from './hexTileEncoder';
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
  tilePoints,
  tilesFor,
  type Hex,
  type LngLat,
  type TileId,
} from './occGrid';
import { viewOf, type MapView } from './screen';
import type { HexTiles } from './style';
import { mayHoldRecords, WORLD_CELLS_ACROSS, WORLD_CHECK_MIN_LEVEL, type RecordedCells } from './worldCells';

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
/** A move with no change for this long has stopped, or paused. */
const PAUSE_MS = 80;
/** How far past a level's edge a zoom under way goes before the grid changes, so resting on the edge doesn't flicker. */
const LEVEL_SWITCH_MARGIN = 0.05;
/** Zooming out faster than this, in zooms a second, the layer loads for where the zoom is heading. */
const FAST_ZOOM_OUT = 1.5;
/** How far ahead a fast zoom out is looked at. Further, and it overshoots so often that the right level comes later. */
const ZOOM_LEAD_SECONDS = 0.25;
/**
 * Screen points sampled per side to find the tiles in view. A tile is at
 * least 512 px wide at the centre; at the globe's edge it narrows, so sample
 * densely (every ~64 px on a 1000 px map).
 */
const SAMPLES = 17;
/** Grid tiles across one of the map's tiles, at most: the map asks for no more near the poles, however far out. */
const MAX_TILES_ACROSS = 32;

/** Handle on the occurrence hexes the layer keeps loaded for a map. */
export interface OccLayer {
  /** The cells loaded for the view and the tiles around it. */
  cells(): Hex[];
  /** The hexes' tiles to build a style with; null before any are shown. */
  tiles(): HexTiles | null;
  /** The cell containing a point, if any. */
  cellAt(point: LngLat): Hex | undefined;
  /** The cell containing a point at any grid level, wherever it is, loading its tile and the ring around it. */
  findCell(point: LngLat, level: number): Promise<Hex | undefined>;
  /** The grid level the layer would show at this zoom and centre latitude, under the current filters. */
  levelAt(zoom: number, lat: number): number;
  /** The tiles in view at a grid level, the layer's own when left out. */
  viewTiles(level?: number): TileId[];
  /** Draw again, e.g. after `emptyCheck` learns of more empty cells. */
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
  /** A whole new set of cells (new level or filters) is loaded for the view and about to be drawn: their records. */
  onCells?: (totals: number[], level: number) => void;
  /** The records of more of the set's cells, as they load. */
  onMoreCells?: (totals: number[], level: number) => void;
  /** The records asked for are on the map. */
  onShown?: () => void;
  /** The grid level changed (zooming). */
  onLevel: (level: number) => void;
  /** Tiles being loaded (view, ring and look-ahead): done of total. */
  onProgress: (done: number, total: number) => void;
  /** A grid level to draw whatever the view; undefined follows the view. */
  heldLevel?: () => number | undefined;
  /** The latitude the grid level follows wherever the map is centred (a flat map's); undefined follows the map's own. */
  latitude?: () => number | undefined;
  /** Grid levels finer than the view would pick (the share card's small map, so it shows more hexes). */
  finerLevels?: number;
  /** The layer's hexes aren't shown (Spread draws its own cells): it loads nothing until they are. */
  isIdle?: () => boolean;
  /** Tells the cells to leave out, e.g. ones whose exact count is known to be 0; null while there are none to look for. */
  emptyCheck?: () => ((hex: Hex) => boolean) | null;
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
  tileCache?: Map<string, HexTile>;
  /** The map never moves (the share image's hidden map): no ring of tiles is loaded around the view. */
  isStill?: boolean;
}

/** The first answer `find` gives for the items in turn. */
function firstOf<Item, Answer>(items: Item[], find: (item: Item) => Answer | undefined): Answer | undefined {
  for (const item of items) {
    const answer = find(item);
    if (answer !== undefined) return answer;
  }
  return undefined;
}

/**
 * The cell a point is in, from a tile and those around it. A cell on a tile's edge is in several, and its home tile
 * has the count to trust.
 */
function trustedCell(tiles: (HexTile | undefined)[], point: LngLat): Hex | undefined {
  const loaded = tiles.filter((tile) => tile !== undefined);
  const cell = firstOf(loaded, (tile) => tile.cellAt(point));
  if (!cell || cell.properties.home) return cell;
  return firstOf(loaded, (tile) => tile.homeCell(cell.properties.id)) ?? cell;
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

/** Where filters' records are, by the tile cache of the layers that share them (the share card's do). */
const worldCellsByCache = new WeakMap<Map<string, HexTile>, Map<string, RecordedCells>>();

/** The world cells kept beside a tile cache. */
function worldCellsBeside(cache: Map<string, HexTile>): Map<string, RecordedCells> {
  const kept = worldCellsByCache.get(cache) ?? new Map<string, RecordedCells>();
  worldCellsByCache.set(cache, kept);
  return kept;
}

/** The key a tile's hexes are kept under on the hex worker. */
const storeKey = (filter: TileFilter, level: number, tile: TileId) => hexTileUrl(filter, HEX_PER_TILE, level, tile);

/** A grid tile a map tile is built from, and its place in grid tiles from the map tile's top left. */
interface GridPlace {
  tile: TileId;
  dx: number;
  dy: number;
  /** Outside the map tile, beside its edge. */
  isAround: boolean;
}

/** The grid tiles under a map tile `across` of them wide, and the ones around those; x wraps, rows stop at the poles. */
function gridTilesUnder(tile: TileId, across: number, level: number): GridPlace[] {
  const tileCount = 2 ** level;
  const places: GridPlace[] = [];
  for (let dy = -1; dy <= across; dy++) {
    const row = tile.y * across + dy;
    if (row < 0 || row >= tileCount) continue;
    for (let dx = -1; dx <= across; dx++) {
      const column = (((tile.x * across + dx) % tileCount) + tileCount) % tileCount;
      const isAround = dx < 0 || dy < 0 || dx === across || dy === across;
      places.push({ tile: { x: column, y: row }, dx, dy, isAround });
    }
  }
  return places;
}

/** The pixel offset of an easeTo/flyTo `offset` option, which MapLibre accepts as a point or a pair. */
function offsetPixels(offset: PointLike): [number, number] {
  return Array.isArray(offset) ? [offset[0], offset[1]] : [(offset as { x: number }).x, (offset as { y: number }).y];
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
  readonly #cache: Map<string, HexTile>;
  /** Where each filter's records are, from its world tile, by the key its world tile is asked for under. */
  readonly #worldCells: Map<string, RecordedCells>;
  /** World tiles asked for, loaded or not, so each is asked for once. */
  readonly #worldAsked = new Set<string>();
  /** Stops the world tiles' loads when the layer is destroyed. */
  readonly #worldLoads = new AbortController();
  /** Fetches under way, by cache key, each with its level, filter key and a way to cancel it. */
  readonly #inflight = new Map<string, InflightFetch>();
  #filterShown = '';
  /** The records behind each filter key drawn, for building its tiles. */
  readonly #sources = new Map<string, TileSource>();
  /** What the view wants: its tiles, the ring around them, at a filter and level. */
  #want: { filter: string; level: number; view: TileId[]; ring: TileId[] };
  readonly #source: HexSource;
  /** The set last drawn (or loading on the map), and the tiles of it told of (`onCells`, `onMoreCells`). */
  #drawn: HexSet = { filter: '', level: -1 };
  #toldOf = new Set<string>();
  /** Grid tiles that have come in since the last draw, by key. */
  #arrived = new Map<string, TileId>();
  /** The cells known to hold no records in each loaded tile, worked out once until more are learnt of. */
  #hiddenIds = new WeakMap<HexTile, string[]>();
  #high: Job[] = [];
  #low: Job[] = [];
  /** Tiles where the current glide or flight ends: loaded with the view (same level) or after it, until the move ends. */
  #ahead: Job[] = [];
  #later: Job[] = [];
  /** An easeTo or flyTo is under way, whose end is already loading (see `#lookAhead`). */
  #isEasing = false;
  #running = 0;
  #progress = { done: 0, total: 0, keys: new Set<string>() };
  #isDrawQueued = false;
  #lastMoveAt = 0;
  /** The zoom when the map's move was last looked at, for how fast it is zooming. */
  #lastMoveZoom: number;
  /** How fast the map is zooming, in zooms a second (negative going out), evened out over the last few looks. */
  #zoomSpeed = 0;
  #pauseTimer: ReturnType<typeof setTimeout> | undefined;
  readonly #easeTo: MlMap['easeTo'];
  readonly #flyTo: MlMap['flyTo'];
  readonly #stopListeningToFilter: () => void;

  constructor(map: MlMap, options: OccLayerOptions) {
    this.#map = map;
    this.#options = options;
    this.#cache = options.tileCache ?? new Map();
    this.#worldCells = worldCellsBeside(this.#cache);
    this.#level = this.#levelFor(map.getZoom(), map.getCenter().lat);
    this.#lastMoveZoom = map.getZoom();
    this.#want = { filter: '', level: this.#level, view: [], ring: [] };
    this.#source = new HexSource(map, {
      build: (set, zoom, tile) => this.#buildTile(set, zoom, tile),
      levelInView: () => this.#levelInView(),
      onSettled: () => this.#onSettled(),
    });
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
    const viewLevel = gridLevel(zoom, this.#options.latitude?.() ?? lat, ...this.#size());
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
  async #fetchTile({ tile, level, source }: Job, signal: AbortSignal): Promise<HexTile | undefined> {
    const { baseline } = source;
    const [hexes, baselineHexes] = await Promise.all([
      this.#fetchHexes(source.filter, tile, level, signal),
      baseline ? this.#fetchHexes(baseline, tile, level, signal) : undefined,
    ]);
    if (!hexes || !baseline) return hexes;
    // Without the baseline's tile there's nothing to divide by: left unloaded, asked for again next plan.
    if (!baselineHexes) return undefined;
    return hexes.withSharesOf(baselineHexes);
  }

  async #fetchHexes(
    filter: TileFilter,
    tile: TileId,
    level: number,
    signal: AbortSignal,
  ): Promise<HexTile | undefined> {
    const url = storeKey(filter, level, tile);
    const data = await this.#fetchBytes(url, signal);
    if (!data?.byteLength) return data && HexTile.of([], level);
    // A tile that would not decode is left unloaded, and asked for again next plan.
    return decodeTile(data, tile, level, url).catch(() => undefined);
  }

  /** A tile's bytes, none for one with no records; undefined if it fails. */
  async #fetchBytes(url: string, signal: AbortSignal): Promise<ArrayBuffer | undefined> {
    countRequest('tile');
    let response: Response;
    try {
      response = await fetch(url, { signal });
    } catch {
      if (signal.aborted) return undefined;
      this.#options.onFailed();
      return undefined;
    }
    if (await isEmptyTile(response)) return new ArrayBuffer(0);
    if (!response.ok) {
      if (response.status === 429 || response.status >= 500) $gbifStale.set(true);
      return undefined;
    }
    // It fails if cancelled mid-body (by a zoom or new filters): left unloaded, asked for again next plan.
    return response.arrayBuffer().catch(() => undefined);
  }

  /** A set's loaded hexes in a tile; undefined while it isn't in. */
  #hexesOf({ filter, level }: HexSet, tile: TileId): HexTile | undefined {
    return this.#cache.get(tileKey(filter, level, tile));
  }

  /** Ids of a loaded tile's cells known to hold no records. */
  #hiddenIn(hexes: HexTile): string[] {
    const isEmpty = this.#options.emptyCheck?.();
    if (!isEmpty) return [];
    const known = this.#hiddenIds.get(hexes);
    if (known) return known;
    const ids = hexes
      .hexes()
      .filter(isEmpty)
      .map((hex) => hex.properties.id);
    this.#hiddenIds.set(hexes, ids);
    return ids;
  }

  /** Builds a map tile from the grid tiles under it, and those around them for the cells crossing its edge. */
  async #buildTile(set: HexSet, zoom: number, tile: TileId): Promise<BuiltTile> {
    const across = 2 ** (set.level - zoom);
    if (across > MAX_TILES_ACROSS) return { bytes: new ArrayBuffer(0), isComplete: true };
    const source = this.#sources.get(set.filter)!;
    const places = gridTilesUnder(tile, across, set.level);
    const loaded = places.flatMap((place) => {
      const hexes = this.#hexesOf(set, place.tile);
      return hexes?.size ? [{ ...place, hexes }] : [];
    });
    const isWhole = places.every((place) => place.isAround || this.#hexesOf(set, place.tile));
    if (!loaded.length) return { bytes: new ArrayBuffer(0), isComplete: isWhole };
    const parts = loaded.map((place): TilePart => ({
      key: storeKey(source.filter, set.level, place.tile),
      baselineKey: source.baseline && storeKey(source.baseline, set.level, place.tile),
      dx: place.dx,
      dy: place.dy,
    }));
    const hiddenIds = loaded.flatMap(({ hexes }) => this.#hiddenIn(hexes));
    const { bytes, missing } = await encodeOffThread({ zoom, tile, level: set.level, parts, hiddenIds });
    // The worker let some go: forget them here too, so the next plan loads them again.
    for (const [index, part] of parts.entries())
      if (missing.includes(part.key)) this.#cache.delete(tileKey(set.filter, set.level, loaded[index]!.tile));
    return { bytes, isComplete: isWhole && !missing.length };
  }

  /**
   * Draw what is loaded for the view. A whole new set (new level or filters) waits until its view is all in, so the
   * old hexes stay up until then; tiles arriving for the set drawn are built again with their cells.
   */
  #draw() {
    const { filter, level, view, ring } = this.#want;
    const isNewSet = this.#drawn.filter !== filter || this.#drawn.level !== level;
    if (isNewSet && !view.every((tile) => this.#hexesOf(this.#want, tile))) return;
    if (isNewSet) {
      this.#drawn = { filter, level };
      this.#toldOf.clear();
      this.#arrived.clear();
      this.#options.onCells?.(this.#newTotals(view), level);
    }
    const more = this.#newTotals([...view, ...ring]);
    if (more.length) this.#options.onMoreCells?.(more, level);
    this.#source.show(this.#drawn);
    this.#redrawArrivals();
  }

  /** The records of the cells in these tiles not yet told of, each from its home tile, whose count is the one to trust. */
  #newTotals(tiles: TileId[]): number[] {
    return tiles.flatMap((tile) => {
      const key = tileCoordinateKey(tile);
      const hexes = this.#hexesOf(this.#drawn, tile);
      if (!hexes || this.#toldOf.has(key)) return [];
      this.#toldOf.add(key);
      return hexes.homeTotals();
    });
  }

  /** Builds again the map's tiles showing those that have come in, and the loaded ones beside them, whose edges change. */
  #redrawArrivals() {
    const arrived = [...this.#arrived.values()];
    this.#arrived.clear();
    if (!arrived.length) return;
    const beside = ringAround(arrived, this.#drawn.level).filter((tile) => this.#hexesOf(this.#drawn, tile)?.size);
    this.#source.refresh(this.#drawn, [...arrived, ...beside]);
  }

  /** A set is on the map: say so if it is the one wanted, else draw on. */
  #onSettled() {
    if (this.#source.isShown(this.#want)) this.#options.onShown?.();
    else this.#drawSoon();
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
      if (hexes && !signal.aborted) {
        this.#remember(job.key, hexes);
        if (job.filterId === this.#drawn.filter && job.level === this.#drawn.level)
          this.#arrived.set(job.key, job.tile);
      }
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
      if (this.#isInsideEmptyTile(job) || this.#isFarFromRecords(job))
        this.#remember(job.key, HexTile.of([], job.level));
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
    if (!this.#worldAsked.has(worldKey)) void this.#loadWorldTile(worldKey, filter);
    this.#worldAsked.add(worldKey);
    return undefined;
  }

  /** Loads the records' world tile, then plans the view again without the tiles it shows are empty. */
  async #loadWorldTile(worldKey: string, filter: TileFilter) {
    const signal = this.#worldLoads.signal;
    const data = await this.#fetchBytes(hexTileUrl(filter, WORLD_CELLS_ACROSS, 0, WORLD_TILE), signal);
    // Failed or stopped: every tile is asked for, as before, and the world tile isn't asked for again.
    if (!data) return;
    const cells = await decodeWorldTile(data).catch(() => undefined);
    if (!cells || signal.aborted) return;
    this.#worldCells.set(worldKey, cells);
    this.#planView();
  }

  /** Whether a coarser tile of the job's records, already loaded, came back empty. */
  #isInsideEmptyTile({ filterId, level, tile }: Job): boolean {
    for (let coarser = level - 1; coarser >= 0; coarser--) {
      const shift = level - coarser;
      const ancestor = { x: tile.x >> shift, y: tile.y >> shift };
      if (this.#cache.get(tileKey(filterId, coarser, ancestor))?.size === 0) return true;
    }
    return false;
  }

  /** Keeps a decoded tile, dropping the oldest beyond the cache size. */
  #remember(key: string, hexes: HexTile) {
    this.#cache.set(key, hexes);
    if (this.#cache.size > CACHE_TILES) this.#cache.delete(this.#cache.keys().next().value!);
  }

  /**
   * Plan loading for these view tiles (and where a glide or flight will end):
   * they go first, then the ring around the view, then the view for what the
   * map shows next. Queued jobs not started yet are replaced, so a fast drag
   * does not wait behind tiles it has left.
   * @param isPassing The zoom is on its way through this level: ask for no tiles beyond the view.
   */
  #plan(view: TileId[], isPassing = false) {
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
    this.#sources.set(filterId, this.#currentSource());
    const missing = (queue: Job[]) => queue.filter((job) => !this.#cache.has(job.key) && !this.#inflight.has(job.key));
    const first = [...this.#jobs(view, level), ...this.#ahead];
    const second = [...(isPassing ? [] : this.#jobs(ring, level)), ...this.#later];
    // The ring too, so stepping to the next month asks for nothing; it would load that ring once there anyway.
    const loadAhead = [
      ...upcoming.flatMap((source) => this.#jobs(view, level, source)),
      ...upcoming.flatMap((source) => this.#jobs(ring, level, source)),
      ...(isPassing ? [] : this.#coarserJobs()),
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

  /** The next coarser level's tiles over the view and its ring, which zooming out a level brings into view. */
  #coarserJobs(): Job[] {
    const { level, view, ring } = this.#want;
    if (level === 0 || this.#options.isStill || this.#options.heldLevel?.() !== undefined) return [];
    const coarser = needsAdhoc(this.#options.filter()) ? adhocLevel(level - 1) : level - 1;
    const shift = level - coarser;
    const parents = [...view, ...ring].map((tile): TileId => ({ x: tile.x >> shift, y: tile.y >> shift }));
    const unique = new Map(parents.map((tile) => [tileCoordinateKey(tile), tile]));
    return this.#jobs([...unique.values()], coarser);
  }

  #planView() {
    this.#plan(this.viewTiles());
  }

  /** While moving: re-plan once other tiles come into view, and change level as a zoom passes into another. */
  readonly #onMove = () => {
    clearTimeout(this.#pauseTimer);
    this.#pauseTimer = setTimeout(this.#onPause, PAUSE_MS);
    const now = performance.now();
    if (now - this.#lastMoveAt < MOVE_EVERY_MS) return;
    const zoom = this.#map.getZoom();
    const zoomsPerSecond = ((zoom - this.#lastMoveZoom) * 1000) / (now - this.#lastMoveAt);
    this.#lastMoveAt = now;
    this.#lastMoveZoom = zoom;
    // Speeding up counts at once; slowing down is evened out, as a wheel's steps pause between them.
    this.#zoomSpeed = Math.min(zoomsPerSecond, (this.#zoomSpeed + zoomsPerSecond) / 2);
    const next = this.#levelToPassInto(this.#zoomSpeed);
    if (next !== this.#level) {
      this.#passIntoLevel(next);
      return;
    }
    const view = this.viewTiles();
    const shown = new Set(this.#want.view.map(tileCoordinateKey));
    const isSameView = view.length === shown.size && view.every((tile) => shown.has(tileCoordinateKey(tile)));
    if (!isSameView) this.#plan(view);
  };

  /** The map has stopped, though its move ends later (a wheel waits for another step): stop loading for further out. */
  readonly #onPause = () => {
    this.#zoomSpeed = 0;
    if (this.#levelInView() > this.#level) this.#passIntoLevel(this.#levelInView());
  };

  /** The grid level for the map's view now, or for one zoomed in by `zoomOffset` more. */
  #levelInView(zoomOffset = 0): number {
    const map = this.#map;
    return this.#levelFor(map.getZoom() + zoomOffset, map.getCenter().lat);
  }

  /**
   * The level a move under way should load next, given how fast it is zooming. One step at a time, a fast zoom out
   * would leave each level before it had loaded, and bare the globe meanwhile, so it goes to where it is heading; the
   * hexes there show once the view calls for them.
   */
  #levelToPassInto(zoomsPerSecond: number): number {
    if (zoomsPerSecond < -FAST_ZOOM_OUT && !this.#isEasing) {
      const furthestOut = this.#map.getMinZoom() - this.#map.getZoom();
      return Math.min(this.#level, this.#levelInView(Math.max(furthestOut, zoomsPerSecond * ZOOM_LEAD_SECONDS)));
    }
    if (this.#levelInView() > this.#level) return this.#levelInView(-LEVEL_SWITCH_MARGIN);
    return Math.min(this.#level, this.#levelInView(LEVEL_SWITCH_MARGIN));
  }

  /**
   * A zoom under way has crossed into another level: plan it now. A flight passes through levels it doesn't stop at,
   * and its end is loading already, so there only levels whose view is loaded are drawn, and nothing is asked for.
   */
  #passIntoLevel(next: number) {
    const view = this.viewTiles(next);
    if (this.#isEasing && !this.#isLoaded(view, next)) return;
    this.#setLevel(next);
    this.#plan(view, true);
  }

  /** Whether every one of these tiles is loaded, or known to hold no records. */
  #isLoaded(tiles: TileId[], level: number): boolean {
    const jobs = this.#jobs(tiles, level);
    this.#noteKnownEmpty(jobs);
    return jobs.every((job) => this.#cache.has(job.key));
  }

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
    this.#isEasing = false;
    clearTimeout(this.#pauseTimer);
    this.#zoomSpeed = 0;
    const next = this.#levelInView();
    if (next !== this.#level) this.#setLevel(next);
    this.#planView();
  };

  /** Moves to another level, dropping what the old one was still loading. */
  #setLevel(next: number) {
    // Old-level tiles would hold the fetch slots the new view needs; a flight's look-ahead stays.
    const ahead = new Set([...this.#ahead, ...this.#later].map((job) => job.level));
    this.#cancel((inflight) => inflight.level !== next && !ahead.has(inflight.level));
    this.#level = next;
    this.#options.onLevel(next);
  }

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
    this.#isEasing = true;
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

  cells(): Hex[] {
    const { view, ring } = this.#want;
    return this.#mergedCells([...view, ...ring]);
  }

  tiles(): HexTiles | null {
    return this.#source.tiles();
  }

  /** The drawn set's cells in these tiles, less any known to be empty. */
  #mergedCells(tiles: TileId[]): Hex[] {
    const loaded = tiles.flatMap((tile) => {
      const hexes = this.#hexesOf(this.#drawn, tile);
      return hexes?.size ? [hexes] : [];
    });
    const merged = mergeHexes(loaded.map((hexes) => hexes.hexes()));
    for (const id of loaded.flatMap((hexes) => this.#hiddenIn(hexes))) merged.delete(id);
    return [...merged.values()];
  }

  cellAt(point: LngLat): Hex | undefined {
    if (this.#drawn.level < 0) return undefined;
    const tile = tileAt(point, this.#drawn.level);
    const cell = trustedCell(
      [tile, ...ringAround([tile], this.#drawn.level)].map((near) => this.#hexesOf(this.#drawn, near)),
      point,
    );
    return cell && this.#options.emptyCheck?.()?.(cell) ? undefined : cell;
  }

  async findCell(point: LngLat, level: number): Promise<Hex | undefined> {
    const centre = tileAt(point, level);
    // Its neighbours too, so a cell split across a tile edge is merged whole.
    const jobs = this.#jobs([centre, ...ringAround([centre], level)], level);
    const loaded = await Promise.all(jobs.map((job) => this.#loadTile(job)));
    return trustedCell(loaded, point);
  }

  /** A tile's hexes from the cache, or fetched outside the view's queue (none if it fails). */
  async #loadTile(job: Job): Promise<HexTile | undefined> {
    const cached = this.#cache.get(job.key);
    if (cached) return cached;
    const hexes = await this.#fetchTile(job, new AbortController().signal);
    if (hexes) this.#remember(job.key, hexes);
    return hexes;
  }

  redraw() {
    this.#hiddenIds = new WeakMap();
    this.#source.refresh(this.#drawn, this.#want.view);
  }

  destroy() {
    // Emptied first, or each cancelled fetch would start the next one queued.
    this.#high = [];
    this.#low = [];
    this.#cancel(() => true);
    this.#worldLoads.abort();
    this.#source.destroy();
    clearTimeout(this.#pauseTimer);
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
    cells: () => layer.cells(),
    tiles: () => layer.tiles(),
    cellAt: (point) => layer.cellAt(point),
    findCell: (point, level) => layer.findCell(point, level),
    levelAt: (zoom, lat) => layer.levelAt(zoom, lat),
    viewTiles: (level) => layer.viewTiles(level),
    redraw: () => layer.redraw(),
    destroy: () => layer.destroy(),
  };
}
