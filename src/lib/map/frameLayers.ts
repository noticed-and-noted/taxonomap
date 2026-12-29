/**
 * A GIF frame's own data on the share card's hidden map, so the map on the page keeps its month or year: Migration's
 * month, loaded by an occurrence layer of the hidden map's own, or Spread's cells for the year.
 */
import type { GeoJSONSource, Map as MlMap } from 'maplibre-gl';
import { createOccLayer, type OccLayer, type OccLayerOptions, type TileSource } from './occLayer';
import type { HexTile } from './hexTile';
import { dotTileZoom } from './dotScale';
import { showShareDots, type DotFrame } from './shareDots';
import { SWITCH_ZOOM_PRECISION, zoomPastLevel } from './occGrid';
import { paintHexLayer, setHexesVisible, showOverlay } from './style';

/** Migration's month: the records to load, and how they are coloured. */
export interface HexFrame {
  kind: 'hexes';
  tiles: TileSource;
  recordScale: number | null;
  /** The density the page map's bins are fitted to, so the image is coloured as the page is. */
  peak: number | null;
  minRecords: number | null;
}

/** Spread's year: its cells, already loaded. */
export interface SpreadFrame {
  kind: 'spread';
  cells: GeoJSON.FeatureCollection;
}

export type MapFrame = HexFrame | SpreadFrame | DotFrame;

/** Shows frames on a map; `isLoading` is true until a month's hexes are in and drawn. */
export interface FrameLayers {
  show: (frame: MapFrame) => void;
  isLoading: () => boolean;
  /**
   * The hexes' grid level at the map's view, which sets their colour bins, or the zoom of the dots' tiles, which sets
   * theirs; 0 for Spread's cells, whose bins are fixed.
   */
  gridLevel: () => number;
  /** The hex drawn at a place, if any. */
  cellAt: OccLayer['cellAt'];
  /** Draws the hexes at a grid level whatever the view; undefined follows the view again. */
  hold: (level: number | undefined) => void;
  /** The zoom nearest the map's at which the view's own hexes are of a grid level; the map's for Spread's. */
  zoomFor: (level: number) => number;
  destroy: () => void;
}

/** What the layers show, shared with the occurrence layer's callbacks. */
interface FrameState {
  map: MlMap;
  /** The month shown; set before the occurrence layer starts. */
  hexFrame: HexFrame | null;
  /** The grid level held; undefined follows the view. */
  heldLevel: number | undefined;
  /** Where the map opened, whose hex size it keeps: it is flat, so moving up or down changes no size on screen. */
  latitude: number;
  isLoading: boolean;
  /**
   * The month shown has been handed to the map. The layer keeps the last month's hexes up until the new month's view is
   * whole, and hands them over a frame after its last tile, so tiles being in isn't enough to draw a frame.
   */
  isDrawn: boolean;
  /** Tells the occurrence layer the month changed; set as it starts. */
  onFilterChange: (() => void) | null;
}

const sourceOf = (map: MlMap, id: string) => map.getSource(id) as GeoJSONSource | undefined;

/** Colours the month's hexes; only called once a month is shown. */
function paint(state: FrameState) {
  const { tiles, ...colouring } = state.hexFrame!;
  paintHexLayer(state.map, { isShare: tiles.baseline !== null, ...colouring });
}

/**
 * Tiles shared by the share card's preview and every hidden map that renders its image, so remaking the image after a
 * pan or a new setting fetches only the tiles none of them has loaded.
 */
const shareTiles = new Map<string, HexTile>();

/** The share card's map is small, so it draws a grid level finer than its zoom would give, for more hexes. */
const SHARE_FINER_LEVELS = 1;

/** How the hidden map's occurrence layer reads the month shown and draws and reports what it loads. */
function occurrenceOptions(state: FrameState, isStill: boolean): OccLayerOptions {
  return {
    tileCache: shareTiles,
    isStill,
    filter: () => state.hexFrame!.tiles.filter,
    baseline: () => state.hexFrame!.tiles.baseline,
    listenFilter: (onChange) => {
      state.onFilterChange = onChange;
      return () => (state.onFilterChange = null);
    },
    heldLevel: () => state.heldLevel,
    latitude: state.latitude,
    finerLevels: SHARE_FINER_LEVELS,
    onShown: () => (state.isDrawn = true),
    // Its cells carry their level, and with it their bins.
    onLevel: () => {},
    onProgress: (done, total) => (state.isLoading = done < total),
    // GBIF couldn't be reached: the frame draws what it has rather than waiting for tiles that won't come.
    onFailed: () => {
      state.isLoading = false;
      state.isDrawn = true;
    },
  };
}

/** The zoom nearest the map's at which a layer's hexes are of a grid level. */
function zoomForLevel(map: MlMap, layer: OccLayer, level: number): number {
  const { lat } = map.getCenter();
  const zoomPast = (passed: number) =>
    Math.min(
      zoomPastLevel((zoom) => layer.levelAt(zoom, lat), passed, map.getMaxZoom()),
      map.getMaxZoom(),
    );
  return Math.min(Math.max(map.getZoom(), zoomPast(level - 1)), zoomPast(level) - SWITCH_ZOOM_PRECISION);
}

/**
 * Frame layers for a map whose style has the occurrence and spread sources (a copy of the page map's).
 * @param map The hidden map; its occurrence layer starts with the first month shown.
 * @param options.isStill The map never moves, so needs no tiles beyond its view.
 */
export function createFrameLayers(map: MlMap, { isStill = false } = {}): FrameLayers {
  const state: FrameState = {
    map,
    hexFrame: null,
    heldLevel: undefined,
    latitude: map.getCenter().lat,
    isLoading: false,
    isDrawn: true,
    onFilterChange: null,
  };
  let occurrenceLayer: OccLayer | null = null;
  let isDots = false;

  const showHexes = (frame: HexFrame) => {
    state.hexFrame = frame;
    state.isDrawn = false;
    if (occurrenceLayer) state.onFilterChange!();
    else occurrenceLayer = createOccLayer(map, occurrenceOptions(state, isStill));
    paint(state);
  };
  const levelNow = () => occurrenceLayer?.levelAt(map.getZoom(), map.getCenter().lat) ?? 0;

  return {
    show: (frame) => {
      // The style is a copy of the page's, whose hexes may be showing (or hidden) from another view.
      setHexesVisible(map, frame.kind === 'hexes');
      showOverlay(map, 'spread', frame.kind === 'spread');
      isDots = frame.kind === 'dots';
      if (frame.kind === 'spread') sourceOf(map, 'spread')?.setData(frame.cells);
      else if (frame.kind === 'dots') showShareDots(map, frame);
      else showHexes(frame);
    },
    isLoading: () => state.isLoading || !state.isDrawn,
    gridLevel: () => (isDots ? dotTileZoom(map.getZoom()) : (state.heldLevel ?? levelNow())),
    cellAt: (point) => occurrenceLayer?.cellAt(point),
    hold: (level) => {
      state.heldLevel = level;
      state.onFilterChange?.();
    },
    zoomFor: (level) => (occurrenceLayer ? zoomForLevel(map, occurrenceLayer, level) : map.getZoom()),
    destroy: () => occurrenceLayer?.destroy(),
  };
}
