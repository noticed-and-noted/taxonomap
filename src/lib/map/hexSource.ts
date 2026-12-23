/**
 * Draws the occurrence hexes from vector tiles built on the hex worker (hexTileEncoder.ts), which MapLibre asks for
 * through a protocol of our own. Cells never pass through the page's main thread on their way to the map, and
 * zooming within a grid level asks for nothing new.
 *
 * The style has two places for hexes. One shows a set (one filter at one grid level); another set loads unseen in the
 * other, and the two trade places in a single frame once its tiles are in, so a change of level or filter is never
 * half drawn.
 */
import type { AddLayerObject, Map as MlMap, MapSourceDataEvent, RequestParameters } from 'maplibre-gl';
import { hexLayer, hexSourceSpec, HEX_SLOTS, shownHexSlot, SPREAD_LAYER, type HexSlot, type HexTiles } from './style';
import type { TileId } from './occGrid';

/** The protocol of the hexes' tile URLs, to register with MapLibre's `addProtocol` beside `answerHexTile`. */
export const HEX_PROTOCOL = 'hexes';

/**
 * What a map drawing the hexes needs among its options. Past a source's finest zoom MapLibre slices its tiles smaller,
 * and keeps each slice by URL: a tile built again as more cells came in went on showing slices of its first build. Kept
 * whole at every zoom (22 is as far as a map goes), tiles always show their latest build, and there are fewer to draw.
 */
export const HEX_MAP_OPTIONS = { zoomLevelsToOverscale: 22 } as const;

/** One filter's hexes at one grid level. */
export interface HexSet {
  filter: string;
  level: number;
}

/** A tile for the map, and whether everything under it had loaded. */
export interface BuiltTile {
  bytes: ArrayBuffer;
  isComplete: boolean;
}

/** A tile of the map's own, which shows one or more grid tiles. */
interface DrawnTile extends TileId {
  z: number;
}

export interface HexSourceOptions {
  /** Builds one of a set's tiles: `zoom` is at most the set's level. */
  build: (set: HexSet, zoom: number, tile: TileId) => Promise<BuiltTile>;
  /** The grid level that suits the view as it is: a coarser set, loaded ahead of a zoom out, waits until it gets there. */
  levelInView: () => number;
  /** A set has taken its place on the map, or a new style has been put in: time to draw again. */
  onSettled: () => void;
}

/** A tile built before all its cells were in is asked for again after this long, if nothing refreshes it sooner. */
const INCOMPLETE_TILE_MS = 2000;
const COMPLETE_TILE_MS = 24 * 3600 * 1000;
/**
 * A coarser set, or another filter's, still loading after this long is shown as it is, so long as it has some cells: a
 * zoom out keeps bringing new tiles into view. The set shown covers the view of a finer one, which is shown only whole.
 */
const MAX_LOAD_MS = 1000;
/** How many zooms above a grid level the map may draw its cells from: near the poles its tiles are that much larger. */
const MAX_ZOOMS_ABOVE = 5;

const sources = new Map<number, HexSource>();
let nextSourceId = 1;

/**
 * Answers MapLibre's requests for hex tiles, for every map on the page.
 * @returns The tile; empty when its map or set has gone.
 */
export async function answerHexTile({ url }: RequestParameters): Promise<{ data: ArrayBuffer; expires: string }> {
  const [sourceId, setId, zoom, column, row] = url.split('://')[1]!.split('/').map(Number);
  const built = await sources.get(sourceId!)?.build(setId!, zoom!, { x: column!, y: row! });
  const lifetime = built && !built.isComplete ? INCOMPLETE_TILE_MS : COMPLETE_TILE_MS;
  return { data: built?.bytes ?? new ArrayBuffer(0), expires: new Date(Date.now() + lifetime).toUTCString() };
}

/** Keeps a map's hex layers on the set asked for; see the file comment. */
export class HexSource {
  readonly #map: MlMap;
  readonly #options: HexSourceOptions;
  readonly #id = nextSourceId++;
  readonly #sets: HexSet[] = [];
  #shown: HexSet | null = null;
  /** Tiles being built or on their way to the map, by `buildKey`, whether more of their cells have come in since, and
   * whether they have any. */
  readonly #underWay = new Map<string, { isOutdated: boolean; hasCells: boolean }>();
  /** The set loading unseen, and whether any of its cells are on the map yet. */
  #loading: { set: HexSet; slot: HexSlot; timer: ReturnType<typeof setTimeout>; hasCells: boolean } | null = null;

  constructor(map: MlMap, options: HexSourceOptions) {
    this.#map = map;
    this.#options = options;
    sources.set(this.#id, this);
    map.on('sourcedata', this.#onSourceData);
    map.on('render', this.#swapIfReady);
    map.on('style.load', this.#onStyle);
  }

  /** The tiles to build a style with: the set shown, or about to be. */
  tiles(): HexTiles | null {
    const set = this.#shown ?? this.#loading?.set;
    return set ? this.#tilesOf(set) : null;
  }

  /** Whether a set is the one on the map. */
  isShown(set: HexSet): boolean {
    return this.#shown === this.#known(set);
  }

  build(setId: number, zoom: number, tile: TileId): Promise<BuiltTile> {
    const set = this.#sets[setId]!;
    const underWay = { isOutdated: false, hasCells: false };
    this.#underWay.set(buildKey(set, { ...tile, z: zoom }), underWay);
    return this.#options.build(set, zoom, tile).then((built) => {
      underWay.hasCells = built.bytes.byteLength > 0;
      return built;
    });
  }

  /**
   * Shows a set once its tiles are in and its cells aren't too large for the view. One already loading takes its place
   * first, unless this overtakes it, so a fast zoom through many levels still draws some of them; `onSettled` then asks
   * again.
   */
  show(wanted: HexSet): void {
    const set = this.#known(wanted);
    if (this.#shown === set) {
      this.#dropLoading();
      return;
    }
    if (this.#loading && !this.#isOvertaken(this.#loading, set)) return;
    this.#dropLoading();
    const slot = shownHexSlot(this.#map);
    // No style yet, or one still loading: `style.load` asks again.
    if (slot) this.#load(set, slot);
  }

  /** Builds again the drawn tiles that show any of these grid tiles, or cells of theirs that cross an edge. */
  refresh(wanted: HexSet, tiles: readonly TileId[]): void {
    const set = this.#known(wanted);
    const shownSlot = this.#shown === set ? shownHexSlot(this.#map) : null;
    const slot = shownSlot ?? (this.#loading?.set === set ? this.#loading.slot : null);
    if (!slot || !tiles.length) return;
    const drawnTiles = drawnTilesOver(tiles, set.level);
    for (const tile of drawnTiles) {
      const underWay = this.#underWay.get(buildKey(set, tile));
      if (underWay) underWay.isOutdated = true;
    }
    this.#map.refreshTiles(slot.source, drawnTiles);
  }

  destroy(): void {
    clearTimeout(this.#loading?.timer);
    sources.delete(this.#id);
    this.#map.off('sourcedata', this.#onSourceData);
    this.#map.off('render', this.#swapIfReady);
    this.#map.off('style.load', this.#onStyle);
  }

  /** The one object standing for a set, so sets compare by identity and keep their URL. */
  #known({ filter, level }: HexSet): HexSet {
    const known = this.#sets.find((set) => set.filter === filter && set.level === level);
    if (known) return known;
    const added = { filter, level };
    this.#sets.push(added);
    return added;
  }

  #tilesOf(set: HexSet): HexTiles {
    return { url: `${HEX_PROTOCOL}://${this.#id}/${this.#sets.indexOf(set)}/{z}/{x}/{y}`, level: set.level };
  }

  /** Whether a set is waiting for a zoom out to reach it, where showing it now would flash cells of the wrong size. */
  #isEarly(set: HexSet): boolean {
    const shown = this.#shown;
    return shown?.filter === set.filter && set.level < shown.level && set.level < this.#options.levelInView();
  }

  /**
   * Whether the set loading gives way: a zoom out stopped short of it, or passed it before any of its cells were in. One
   * still ahead of the view is kept for a coarser one, as it is due sooner.
   */
  #isOvertaken({ set, hasCells }: { set: HexSet; hasCells: boolean }, wanted: HexSet): boolean {
    if (set === wanted || set.filter !== wanted.filter) return false;
    if (wanted.level > set.level) return this.#isEarly(set);
    return !hasCells && set.level > this.#options.levelInView();
  }

  /** Shows the set loading once it is all in and the view has reached it. */
  readonly #swapIfReady = () => {
    if (!this.#loading) return;
    const { set, slot } = this.#loading;
    if (this.#map.getLayer(slot.layer) && this.#map.isSourceLoaded(slot.source) && !this.#isEarly(set)) this.#swap();
  };

  /** Puts a set in the free slot, unseen, coloured and filtered as the shown one is. */
  #load(set: HexSet, shownSlot: HexSlot) {
    const map = this.#map;
    const slot = HEX_SLOTS.find((candidate) => candidate !== shownSlot)!;
    this.#empty(slot);
    map.addSource(slot.source, hexSourceSpec(this.#tilesOf(set)));
    map.addLayer(unseenCopy(map, shownSlot, slot), SPREAD_LAYER);
    this.#loading = { set, slot, timer: setTimeout(this.#onLate, MAX_LOAD_MS), hasCells: false };
  }

  /** Clears a slot, freeing its tiles. */
  #empty(slot: HexSlot) {
    if (this.#map.getLayer(slot.layer)) this.#map.removeLayer(slot.layer);
    if (this.#map.getSource(slot.source)) this.#map.removeSource(slot.source);
  }

  #dropLoading() {
    if (!this.#loading) return;
    clearTimeout(this.#loading.timer);
    this.#map.setLayoutProperty(this.#loading.slot.layer, 'visibility', 'none');
    this.#loading = null;
  }

  readonly #onSourceData = ({ sourceId, coord }: MapSourceDataEvent) => {
    if (coord) this.#onTileIn(sourceId, coord.canonical);
    if (sourceId === this.#loading?.slot.source) this.#swapIfReady();
  };

  /** `refreshTiles` passes over a tile still loading, so one whose cells came in meanwhile is built again once it's in. */
  #onTileIn(sourceId: string, { x, y, z }: DrawnTile) {
    const loading = sourceId === this.#loading?.slot.source ? this.#loading : null;
    const set = loading?.set ?? this.#shown;
    if (!set) return;
    const key = buildKey(set, { x, y, z });
    const underWay = this.#underWay.get(key);
    this.#underWay.delete(key);
    if (loading && underWay?.hasCells) loading.hasCells = true;
    if (underWay?.isOutdated) this.#map.refreshTiles(sourceId, [{ x, y, z }]);
  }

  /** The set loading has taken long: shows it if that beats what is shown, else gives it as long again. */
  readonly #onLate = () => {
    const { set, slot, hasCells } = this.#loading!;
    // Another style is being put in, whose own `style.load` asks again.
    if (!this.#map.getLayer(slot.layer)) return;
    const isFiner = this.#shown?.filter === set.filter && this.#shown.level < set.level;
    if (hasCells && !isFiner && !this.#isEarly(set)) this.#swap();
    else this.#loading!.timer = setTimeout(this.#onLate, MAX_LOAD_MS);
  };

  /** Shows the loaded set in place of the last one, both changes in the same frame. */
  readonly #swap = () => {
    // Called only while a set loads: both its timer and the events it waits for go with it.
    const { set, slot, timer } = this.#loading!;
    const map = this.#map;
    const last = shownHexSlot(map)!;
    clearTimeout(timer);
    this.#loading = null;
    map.setPaintProperty(slot.layer, 'fill-opacity', map.getPaintProperty(last.layer, 'fill-opacity'));
    // Spread may have come up, or gone, while it loaded.
    map.setLayoutProperty(slot.layer, 'visibility', map.getLayoutProperty(last.layer, 'visibility'));
    map.setPaintProperty(last.layer, 'fill-opacity', 0);
    map.setLayoutProperty(last.layer, 'visibility', 'none');
    this.#shown = set;
    this.#options.onSettled();
  };

  /** A new style has the set it was built with, or another map's when copied from one. */
  readonly #onStyle = () => {
    clearTimeout(this.#loading?.timer);
    this.#loading = null;
    const slot = shownHexSlot(this.#map);
    const source = slot && (this.#map.getSource(slot.source) as { tiles?: string[] } | undefined);
    this.#shown = this.#sets.find((set) => source?.tiles?.[0] === this.#tilesOf(set).url) ?? null;
    this.#options.onSettled();
  };
}

/** Names a tile of a set. */
const buildKey = (set: HexSet, { x, y, z }: DrawnTile) => `${set.filter}|${set.level}|${z}/${x}/${y}`;

/** The map tiles, at each zoom they may be drawn from, that show grid tiles or cells crossing their edges. */
function drawnTilesOver(tiles: readonly TileId[], level: number): DrawnTile[] {
  const drawn = new Map<string, DrawnTile>();
  for (const tile of tiles) {
    for (let above = 0; above <= Math.min(level, MAX_ZOOMS_ABOVE); above++) {
      const drawnTile = { x: tile.x >> above, y: tile.y >> above, z: level - above };
      drawn.set(`${drawnTile.z}/${drawnTile.x}/${drawnTile.y}`, drawnTile);
    }
  }
  return [...drawn.values()];
}

/** The shown hex layer's look for the other slot, seen by nobody until it is swapped in. */
function unseenCopy(map: MlMap, shown: HexSlot, slot: HexSlot): AddLayerObject {
  const filter = map.getFilter(shown.layer);
  return hexLayer(slot, {
    color: map.getPaintProperty(shown.layer, 'fill-color'),
    opacity: 0,
    visibility: map.getLayoutProperty(shown.layer, 'visibility')!,
    ...(filter && { filter }),
  });
}
