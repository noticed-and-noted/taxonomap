/**
 * The hexagons of GIS mode's layers on the page's map: each layer that is on has a worker and a map layer of its own,
 * stacked as the viewer lists them.
 */
import type { Map as MlMap } from 'maplibre-gl';
import { RECORD_BINS, subjectName, type LayerSubject, type MapLayer } from '~/lib/gis/layers';
import { rampColors } from '~/lib/ramp';
import { groupOf, type GroupCatalogue } from '~/lib/richness/catalogue';
import { openGroups, type GroupClient } from '~/lib/richness/groupClient';
import { VALUES_PER_HEX, type GroupHexes } from '~/lib/richness/groupHexes';
import type { HexLevel } from '~/lib/richness/groupMaps';
import type { GridHex } from '~/lib/richness/hexGrid';
import { coloursFor } from '~/lib/richness/view';
import { createHexValueLayer, parseHexColour, type HexLook, type HexValueLayer } from './hexValueLayer';
import { groupViewOf, startGroupWorker } from './richnessHexes';
import { SPREAD_LAYER, type MapColors } from './style';

/** The coastline's lower layer, which the hexagons go under. */
export const COAST_HALO = 'gis-coast-halo';
/** How far each hexagon's corners are drawn in, in px: a sliver of the map between them tells neighbours apart. */
const HEX_GAP = 1.25;
/** Which of a hexagon's numbers says to draw it faintly. */
const FAINT_VALUE = 3;
const PERCENT = 100;
/** The share of a layer's own strength it keeps under the dots. */
const UNDER_DOTS_SHARE = 0.35;

/** What to draw, read afresh each time, and where to report. */
export interface GisLayersOptions {
  layers: () => readonly MapLayer[];
  /** The size of hexagon to draw; null to follow the zoom. */
  level: () => HexLevel | null;
  /** The places drawn at full strength; null for all of them. */
  lit: (level: HexLevel) => ReadonlySet<number> | null;
  picked: () => readonly GridHex[];
  hovered: () => GridHex | null;
  isCoastShown: () => boolean;
  /** Whether dots are drawn over the hexagons, which then step back so both can be read. */
  isUnderDots: () => boolean;
  colours: () => Pick<MapColors, 'accent' | 'bg' | 'text'> & { bare: string };
  onStatus: (status: 'loading' | 'ready' | 'failed') => void;
}

/** One of the viewer's layers on the map. */
interface Stacked {
  client: GroupClient;
  status: 'loading' | 'ready' | 'failed';
  drawn?: { hexes: GroupHexes; level: HexLevel; layer: HexValueLayer };
}

const layerId = (name: string) => `gis-${name}`;

/** Takes a layer off the map if it is there. */
export function removeLayer(map: MlMap, id: string) {
  if (map.getLayer(id)) map.removeLayer(id);
}

/** How a layer's hexagons look. */
function lookOf(
  { subject, strength }: MapLayer,
  { bare, bg }: ReturnType<GisLayersOptions['colours']>,
  isUnderDots: boolean,
): HexLook {
  const ramp = rampColors().map(parseHexColour);
  const colours =
    subject.kind === 'records'
      ? { colours: ramp, bins: RECORD_BINS, measure: 'records' as const }
      : coloursFor('recorded', ramp, RECORD_BINS);
  return {
    ...colours,
    bare: parseHexColour(bare),
    backdrop: parseHexColour(bg),
    opacity: (strength / PERCENT) * (isUnderDots ? UNDER_DOTS_SHARE : 1),
    gap: HEX_GAP,
  };
}

/** A copy of the hexagons' numbers that says which are drawn faintly. */
function dimmed({ values, places }: GroupHexes, lit: ReadonlySet<number> | null): Float32Array {
  const next = values.slice();
  places.forEach((place, index) => {
    next[index * VALUES_PER_HEX + FAINT_VALUE] = Number(lit !== null && !lit.has(place));
  });
  return next;
}

type Stack = Map<string, Stacked>;

const shownOf = (options: GisLayersOptions) => options.layers().filter(({ isOn }) => isOn);

/** How the hexagons already loaded are put on the map. */
function createPainter(map: MlMap, options: GisLayersOptions, stack: Stack) {
  function recolour() {
    const colours = options.colours();
    for (const entry of shownOf(options))
      stack.get(subjectName(entry.subject))?.drawn?.layer.setLook(lookOf(entry, colours, options.isUnderDots()));
  }

  /** Takes the hexagons off and puts them back, the bottom layer first. */
  function draw() {
    for (const name of stack.keys()) removeLayer(map, layerId(name));
    // A style still loading draws them once it is in.
    if (!map.getLayer(SPREAD_LAYER)) return;
    const above = map.getLayer(COAST_HALO) ? COAST_HALO : SPREAD_LAYER;
    for (const { subject } of shownOf(options).toReversed()) {
      const drawn = stack.get(subjectName(subject))?.drawn;
      if (drawn) map.addLayer(drawn.layer, above);
    }
    recolour();
  }

  function dim() {
    for (const { drawn } of stack.values()) drawn?.layer.setValues(dimmed(drawn.hexes, options.lit(drawn.level)));
  }

  return { recolour, draw, dim };
}

/** What a layer's worker tells the stack. */
interface LayerEvents {
  onDrawable: () => void;
  onStatus: () => void;
}

/** Starts a layer's worker, which keeps its entry in the stack up to date. */
function openLayer(
  subject: LayerSubject,
  { index }: GroupCatalogue,
  options: GisLayersOptions,
  { onDrawable, onStatus }: LayerEvents,
): Stacked {
  const client = openGroups(startGroupWorker(), index, {
    onHexes(hexes, { level }) {
      const layer = createHexValueLayer(layerId(subjectName(subject)), hexes.shapes);
      layer.setValues(dimmed(hexes, options.lit(level)));
      Object.assign(entry, { status: 'ready', drawn: { hexes, level, layer } });
      onDrawable();
      onStatus();
    },
    onFail() {
      entry.status = 'failed';
      onStatus();
    },
  });
  const entry: Stacked = { client, status: 'loading' };
  return entry;
}

/** The viewer's layers that are on, each with a worker of its own, kept on the map in their order. */
export function createStack(map: MlMap, options: GisLayersOptions) {
  const stack: Stack = new Map();
  const { recolour, draw, dim } = createPainter(map, options, stack);

  function report() {
    const statuses = [...stack.values()].map(({ status }) => status);
    const worst = (['failed', 'loading'] as const).find((status) => statuses.includes(status));
    options.onStatus(worst ?? 'ready');
  }

  function close(name: string) {
    stack.get(name)!.client.stop();
    removeLayer(map, layerId(name));
    stack.delete(name);
  }

  /** Asks each layer that is on for the hexagons in view, and lets go of the others. */
  function load(catalogue: GroupCatalogue, level: HexLevel) {
    const wanted = shownOf(options).map(({ subject }) => subject);
    const names = new Set(wanted.map(subjectName));
    [...stack.keys()].filter((name) => !names.has(name)).forEach(close);
    for (const subject of wanted) {
      const name = subjectName(subject);
      const entry = stack.get(name) ?? openLayer(subject, catalogue, options, { onDrawable: draw, onStatus: report });
      stack.set(name, entry);
      const group = groupOf(catalogue.table, subject.kind === 'recorded' ? subject.group : null);
      if (entry.client.ask(groupViewOf(map, group, level))) entry.status = 'loading';
    }
    report();
  }

  return { load, draw, recolour, dim, clear: () => [...stack.keys()].forEach(close) };
}
