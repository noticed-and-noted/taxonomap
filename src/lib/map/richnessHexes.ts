/**
 * The richness maps' hexagons on the page's map: loads the group's hexagons in view at the size picked
 * or the one that suits the zoom, draws and colours them, and says which one is at a point.
 */
import type { Map as MlMap } from 'maplibre-gl';
import { rampColors } from '~/lib/ramp';
import { groupOf, loadCatalogue, type GroupCatalogue } from '~/lib/richness/catalogue';
import { openGroups, type GroupClient } from '~/lib/richness/groupClient';
import { hexIndex, VALUES_PER_HEX, type GroupHexes, type GroupView } from '~/lib/richness/groupHexes';
import type { HexLevel } from '~/lib/richness/groupMaps';
import { hexAt as gridHexAt, hexWidthKm, outlineOf, tilesIn, type GridHex } from '~/lib/richness/hexGrid';
import type { RecordingStep } from '~/lib/richness/steps';
import { coloursFor, hexLevelAt, speciesBins, type RichnessColour, type RichnessSize } from '~/lib/richness/view';
import { isMapFlat } from '~/stores/map-shape';
import { createHexOutlineLayer } from './hexOutlineLayer';
import { createHexValueLayer, parseHexColour, type HexValueLayer } from './hexValueLayer';
import { HOVER_LAYER, occOpacity, SELECTED_LAYER, SPREAD_LAYER } from './style';

/** The layer's id in the map's style. */
export const RICHNESS_LAYER = 'richness-hexes';
/** The id of the layer that outlines the hexagon under the pointer and the picked one. */
export const RICHNESS_OUTLINE_LAYER = 'richness-outlines';
/** What is outlined, the last on top, with the layer that outlines Explore's own: they look the same. */
const OUTLINE_LOOKS = { hover: HOVER_LAYER, picked: SELECTED_LAYER } as const;

/** The hexagon under the pointer, or the picked one. */
export type RichnessOutline = keyof typeof OUTLINE_LOOKS;

/** How the map is getting on, and the size of its hexagons. */
export interface RichnessMapState {
  status: 'loading' | 'ready' | 'empty' | 'failed';
  level: HexLevel;
  /** How wide they are in the middle of the map; those nearer a pole are narrower. */
  widthKm: number;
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
export interface RichnessHex extends GridHex {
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
  /** Outlines a hexagon, drawn or not, or none. */
  outline: (kind: RichnessOutline, hex: GridHex | null) => void;
  /** Takes them off the map and stops loading. */
  stop: () => void;
}

/** What is on the map. */
interface Drawn extends GroupHexes {
  view: GroupView;
  /** The richness the group's colours are fitted to. */
  peak: number;
}

/** The hexagon that holds a point, or null past the grid's ends. */
export function richnessHexAt(lng: number, lat: number, level: HexLevel): GridHex | null {
  return gridHexAt([lng, lat], level) ?? null;
}

/** The size of the hexagons to draw: the one picked, or the one that suits the zoom. */
export function levelOf(map: MlMap, size: RichnessSize): HexLevel {
  const { clientWidth: width, clientHeight: height } = map.getCanvas();
  // The flat map's hexagons are one size on screen at every latitude, the equator's.
  const lat = isMapFlat() ? 0 : map.getCenter().lat;
  return hexLevelAt({ lat, zoom: map.getZoom(), width, height }, size);
}

/** What to load of a group to fill the map with hexagons of a level. */
export function groupViewOf(map: MlMap, group: number, level: HexLevel): GroupView {
  const bounds = map.getBounds();
  const box = { west: bounds.getWest(), south: bounds.getSouth(), east: bounds.getEast(), north: bounds.getNorth() };
  return { group, level, tiles: tilesIn(box, level) };
}

/** Starts a worker that loads a group's hexagons, for `openGroups`. */
export function startGroupWorker(): Worker {
  return new Worker(new URL('../richness/groupHexes.worker.ts', import.meta.url), { type: 'module' });
}

/** The layer of outlines, in the colours and widths the style gives Explore's. */
function createOutlines(map: MlMap) {
  const layer = createHexOutlineLayer(RICHNESS_OUTLINE_LAYER);
  const hexes: Partial<Record<RichnessOutline, GridHex | null>> = {};

  function outlined(kind: RichnessOutline) {
    const hex = hexes[kind];
    const look = OUTLINE_LOOKS[kind];
    if (!hex || !map.getLayer(look)) return [];
    const colour = parseHexColour(map.getPaintProperty(look, 'line-color') as string);
    return [{ corners: outlineOf(hex).corners, colour, width: map.getPaintProperty(look, 'line-width') as number }];
  }

  const update = () => layer.setOutlines([...outlined('hover'), ...outlined('picked')]);

  function clear() {
    if (map.getLayer(RICHNESS_OUTLINE_LAYER)) map.removeLayer(RICHNESS_OUTLINE_LAYER);
  }

  /** Puts them on top of the map's style. */
  function redraw() {
    clear();
    update();
    map.addLayer(layer);
  }

  function outline(kind: RichnessOutline, hex: GridHex | null) {
    const shown = hexes[kind];
    if (shown?.place === hex?.place && shown?.level === hex?.level) return;
    hexes[kind] = hex;
    update();
  }

  return { redraw, clear, outline };
}

/** The hexagons' layer: what is drawn, in what colours, and what is where. */
function createDrawing(map: MlMap, options: RichnessHexesOptions) {
  const outlines = createOutlines(map);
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
    outlines.clear();
  }

  function redraw() {
    // A style still loading draws them once it is in.
    if (!drawn || !map.getLayer(SPREAD_LAYER)) return;
    clear();
    layer = createHexValueLayer(RICHNESS_LAYER, drawn.shapes);
    layer.setValues(drawn.values);
    recolour();
    map.addLayer(layer, SPREAD_LAYER);
    outlines.redraw();
  }

  function show(hexes: GroupHexes, view: GroupView, peak: number) {
    drawn = { ...hexes, view, peak };
    redraw();
  }

  function hexAt(lng: number, lat: number): RichnessHex | undefined {
    if (!drawn) return undefined;
    const { level } = drawn.view;
    const hex = gridHexAt([lng, lat], level);
    const index = hex ? hexIndex(drawn.places, hex.place) : -1;
    if (!hex || index < 0) return undefined;
    const step = drawn.values[index * VALUES_PER_HEX + 1] as RecordingStep;
    return { ...hex, found: drawn.found[index]!, step };
  }

  return { show, recolour, redraw, clear, hexAt, outline: outlines.outline };
}

/** Reports how the map is getting on, or the last status again once the map has moved: how wide the hexagons are changes. */
function createReporter(map: MlMap, options: RichnessHexesOptions) {
  let status: RichnessMapState['status'] = 'loading';

  return (next = status) => {
    status = next;
    const level = levelOf(map, options.size());
    options.onState({ status, level, widthKm: hexWidthKm(level, map.getCenter().lat) });
  };
}

/** Starts drawing on a map, whose style must have Spread's layer: these go just under it. */
export function createRichnessHexes(map: MlMap, options: RichnessHexesOptions): RichnessHexes {
  const { show, recolour, redraw, clear, hexAt, outline } = createDrawing(map, options);
  let catalogue: GroupCatalogue | undefined;
  let client: GroupClient | undefined;
  let isStopped = false;

  const report = createReporter(map, options);

  function open({ index, table }: GroupCatalogue): GroupClient {
    return openGroups(startGroupWorker(), index, {
      onHexes(hexes, view) {
        show(hexes, view, table.peaks[view.group]!);
        report(hexes.places.length ? 'ready' : 'empty');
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
    if (client.ask(groupViewOf(map, groupOf(catalogue.table, options.group()), levelOf(map, options.size())))) {
      report('loading');
      return;
    }
    recolour();
    report();
  }

  function stop() {
    isStopped = true;
    client?.stop();
    clear();
  }

  return { refresh, redraw, recolour, hexAt, outline, stop };
}
