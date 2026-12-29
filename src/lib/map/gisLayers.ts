/**
 * GIS mode's hexagons on the page's map: a layer of them for each of the viewer's layers that is on, stacked as listed,
 * with the coastline over them. Those outside what is selected are drawn faintly.
 */
import type { Map as MlMap } from 'maplibre-gl';
import { loadCoast } from '~/lib/gis/coast';
import { loadCatalogue, type GroupCatalogue } from '~/lib/richness/catalogue';
import type { HexLevel } from '~/lib/richness/groupMaps';
import { outlineOf, type GridHex } from '~/lib/richness/hexGrid';
import { COAST_HALO, createStack, removeLayer, type GisLayersOptions } from './gisStack';
import { createHexOutlineLayer, type HexOutline } from './hexOutlineLayer';
import { parseHexColour } from './hexValueLayer';
import { levelOf } from './richnessHexes';
import { DRAWN_LAYER, SPREAD_LAYER } from './style';

const COAST = 'gis-coast';
const OUTLINES = 'gis-outlines';
const PICKED_WIDTH = 3;
const HOVERED_WIDTH = 2;

/** GIS mode's hexagons on the map. */
export interface GisLayers {
  /** Loads what the view and the layers now ask for, and draws the layers in their order. */
  refresh: () => Promise<void>;
  /** Puts everything back after the map's style has changed. */
  redraw: () => void;
  recolour: () => void;
  /** Draws faintly what is now outside the selection. */
  dim: () => void;
  outline: () => void;
  coast: () => void;
  /** The size of the hexagons on the map now. */
  level: () => HexLevel;
  stop: () => void;
}

/** The coastline, loaded the first time it is shown. */
function createCoast(map: MlMap, options: GisLayersOptions) {
  let lines: GeoJSON.MultiLineString | undefined;

  function draw() {
    removeLayer(map, COAST);
    removeLayer(map, COAST_HALO);
    if (map.getSource(COAST)) map.removeSource(COAST);
    if (!lines || !options.isCoastShown() || !map.getLayer(SPREAD_LAYER)) return;
    map.addSource(COAST, { type: 'geojson', data: lines });
    const { text, bg } = options.colours();
    const line = (id: string, colour: string, width: number) =>
      map.addLayer(
        { id, type: 'line', source: COAST, paint: { 'line-color': colour, 'line-width': width, 'line-opacity': 0.8 } },
        SPREAD_LAYER,
      );
    line(COAST_HALO, bg, 3.5);
    line(COAST, text, 1.25);
  }

  async function show() {
    // Without it the map still works, so a failure only leaves the line out.
    if (options.isCoastShown()) lines ??= await loadCoast().catch(() => undefined);
    draw();
  }

  return {
    show,
    draw,
    clear() {
      lines = undefined;
      draw();
    },
  };
}

/** The outlines of the hexagon under the pointer and the picked ones. */
function createOutlines(map: MlMap, options: GisLayersOptions) {
  const layer = createHexOutlineLayer(OUTLINES);

  function update() {
    const { accent, text } = options.colours();
    const outlined = (hex: GridHex, colour: string, width: number): HexOutline => ({
      corners: outlineOf(hex).corners,
      colour: parseHexColour(colour),
      width,
    });
    const hovered = options.hovered();
    layer.setOutlines([
      ...(hovered ? [outlined(hovered, text, HOVERED_WIDTH)] : []),
      ...options.picked().map((hex) => outlined(hex, accent, PICKED_WIDTH)),
    ]);
  }

  function draw() {
    removeLayer(map, OUTLINES);
    if (!map.getLayer(DRAWN_LAYER)) return;
    update();
    map.addLayer(layer, DRAWN_LAYER);
  }

  return { update, draw, clear: () => removeLayer(map, OUTLINES) };
}

/** The groups' catalogue, reporting how its load goes; undefined when it can't be had or drawing has stopped. */
function createCatalogue(options: GisLayersOptions, isStopped: () => boolean) {
  let catalogue: GroupCatalogue | undefined;

  return async (): Promise<GroupCatalogue | undefined> => {
    if (!catalogue) options.onStatus('loading');
    try {
      catalogue ??= await loadCatalogue();
    } catch {
      // A missing file and a lost connection read the same to the viewer, who can only try again.
      if (!isStopped()) options.onStatus('failed');
    }
    return isStopped() ? undefined : catalogue;
  };
}

/** Starts drawing on a map, whose style must have Spread's layer: these go just under it. */
export function createGisLayers(map: MlMap, options: GisLayersOptions): GisLayers {
  let isStopped = false;
  const [coast, outlines, stack] = [createCoast(map, options), createOutlines(map, options), createStack(map, options)];
  const catalogueOf = createCatalogue(options, () => isStopped);

  const level = () => {
    const picked = options.level();
    return levelOf(map, picked === null ? 'auto' : (String(picked) as `${HexLevel}`));
  };

  function redraw() {
    coast.draw();
    stack.draw();
    outlines.draw();
  }

  async function refresh() {
    const catalogue = await catalogueOf();
    if (!catalogue) return;
    stack.load(catalogue, level());
    stack.draw();
  }

  function stop() {
    isStopped = true;
    [stack, coast, outlines].forEach((part) => part.clear());
  }

  outlines.draw();
  void coast.show().then(() => (isStopped ? coast.clear() : stack.draw()));
  const { recolour, dim } = stack;
  return { refresh, redraw, recolour, dim, outline: outlines.update, coast: () => void coast.show(), level, stop };
}
