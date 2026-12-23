/**
 * The richness maps' hexagons on the page's map: loads the group's hexagons in view at the size picked
 * or the one that suits the zoom, draws and colours them, and says which one is at a point.
 */
import { latLngToCell } from 'h3-js';
import type { Map as MlMap } from 'maplibre-gl';
import { rampColors } from '~/lib/ramp';
import { groupOf, loadCatalogue, type GroupCatalogue } from '~/lib/richness/catalogue';
import { openGroups, type GroupClient } from '~/lib/richness/groupClient';
import { VALUES_PER_HEX, type GroupHexes, type GroupView } from '~/lib/richness/groupHexes';
import type { HexLevel } from '~/lib/richness/groupMaps';
import { ringNear } from '~/lib/richness/hexRing';
import type { RecordingStep } from '~/lib/richness/steps';
import { tilesIn } from '~/lib/richness/viewTiles';
import { coloursFor, hexLevelAt, speciesBins, type RichnessColour, type RichnessSize } from '~/lib/richness/view';
import { createHexValueLayer, parseHexColour, type HexValueLayer } from './hexValueLayer';
import { occOpacity, SPREAD_LAYER } from './style';

/** The layer's id in the map's style. */
export const RICHNESS_LAYER = 'richness-hexes';

/** How the map is getting on, and the size of its hexagons. */
export interface RichnessMapState {
  status: 'loading' | 'ready' | 'empty' | 'failed';
  level: HexLevel;
}

/** What to draw, read afresh each time, and where to report. */
export interface RichnessHexesOptions {
  /** The group, as a link names it (`groupRef`); null for all life. */
  group: () => string | null;
  colour: () => RichnessColour;
  size: () => RichnessSize;
  /** The viewer's opacity for the map's hexagons, 0 to 1. */
  opacity: () => number;
  /** The colour of a hexagon with too few records, as `#rrggbb`. */
  bareColour: () => string;
  onState: (state: RichnessMapState) => void;
}

/** One hexagon, as its tip and a click need it. */
export interface RichnessHex {
  cell: string;
  level: HexLevel;
  /** Its outline, lng/lat, closed. */
  ring: [number, number][];
  /** Species found since 1990. */
  found: number;
  step: RecordingStep;
}

/** The hexagons on the map. */
export interface RichnessHexes {
  /** Loads what the view and the group now ask for. */
  refresh: () => Promise<void>;
  /** Puts the hexagons back after the map's style has changed. */
  redraw: () => void;
  recolour: () => void;
  hexAt: (lng: number, lat: number) => RichnessHex | undefined;
  /** Takes them off the map and stops loading. */
  stop: () => void;
}

/** What is on the map, and each hexagon's place in it. */
interface Drawn extends GroupHexes {
  view: GroupView;
  /** The richness the group's colours are fitted to. */
  peak: number;
  places: Map<string, number>;
}

/** The outline of the hexagon at a point. */
export function richnessRing(lng: number, lat: number, level: HexLevel): [number, number][] {
  return ringNear(latLngToCell(lat, lng, level), lng);
}

function levelOf(map: MlMap, size: RichnessSize): HexLevel {
  return hexLevelAt(map.getCenter().lat, map.getZoom(), size);
}

function viewOf(map: MlMap, group: number, size: RichnessSize): GroupView {
  const level = levelOf(map, size);
  const bounds = map.getBounds();
  const box = { west: bounds.getWest(), south: bounds.getSouth(), east: bounds.getEast(), north: bounds.getNorth() };
  return { group, level, tiles: tilesIn(box, level) };
}

/** The hexagons' layer: what is drawn, in what colours, and what is where. */
function createDrawing(map: MlMap, options: RichnessHexesOptions) {
  let layer: HexValueLayer | undefined;
  let drawn: Drawn | undefined;

  function recolour() {
    if (!layer || !drawn) return;
    layer.setLook({
      ...coloursFor(options.colour(), rampColors().map(parseHexColour), speciesBins(drawn.peak, drawn.view.level)),
      bare: parseHexColour(options.bareColour()),
      opacity: occOpacity(map.getZoom(), options.opacity()),
    });
  }

  function clear() {
    if (map.getLayer(RICHNESS_LAYER)) map.removeLayer(RICHNESS_LAYER);
  }

  function redraw() {
    // A style still loading draws them once it is in.
    if (!drawn || !map.getLayer(SPREAD_LAYER)) return;
    clear();
    layer = createHexValueLayer(RICHNESS_LAYER, drawn.shapes);
    layer.setValues(drawn.values);
    recolour();
    map.addLayer(layer, SPREAD_LAYER);
  }

  function show(hexes: GroupHexes, view: GroupView, peak: number) {
    drawn = { ...hexes, view, peak, places: new Map(hexes.cells.map((cell, place) => [cell, place])) };
    redraw();
  }

  function hexAt(lng: number, lat: number): RichnessHex | undefined {
    if (!drawn) return undefined;
    const { level } = drawn.view;
    const cell = latLngToCell(lat, lng, level);
    const place = drawn.places.get(cell);
    if (place === undefined) return undefined;
    const step = drawn.values[place * VALUES_PER_HEX + 1] as RecordingStep;
    return { cell, level, ring: ringNear(cell, lng), found: drawn.found[place]!, step };
  }

  return { show, recolour, redraw, clear, hexAt };
}

/** Starts drawing on a map, whose style must have Spread's layer: these go just under it. */
export function createRichnessHexes(map: MlMap, options: RichnessHexesOptions): RichnessHexes {
  const { show, recolour, redraw, clear, hexAt } = createDrawing(map, options);
  let catalogue: GroupCatalogue | undefined;
  let client: GroupClient | undefined;
  let isStopped = false;

  const report = (status: RichnessMapState['status']) =>
    options.onState({ status, level: levelOf(map, options.size()) });

  function open({ index, table }: GroupCatalogue): GroupClient {
    const worker = new Worker(new URL('../richness/groupHexes.worker.ts', import.meta.url), { type: 'module' });
    return openGroups(worker, index, {
      onHexes(hexes, view) {
        show(hexes, view, table.peaks[view.group]!);
        report(hexes.cells.length ? 'ready' : 'empty');
      },
      onFail: () => report('failed'),
    });
  }

  async function refresh() {
    if (!catalogue) report('loading');
    try {
      catalogue ??= await loadCatalogue();
    } catch {
      // A missing file and a lost connection read the same to the viewer, who can only try again.
      if (!isStopped) report('failed');
      return;
    }
    if (isStopped) return;
    client ??= open(catalogue);
    if (client.ask(viewOf(map, groupOf(catalogue.table, options.group()), options.size()))) report('loading');
    else recolour();
  }

  function stop() {
    isStopped = true;
    client?.stop();
    clear();
  }

  return { refresh, redraw, recolour, hexAt, stop };
}
