/**
 * The HDR trial's glow: the busiest dots drawn again, brighter than white, on a canvas over the map (glowScreen.ts). It is
 * a MapLibre layer that draws nothing on the map itself: being one gets it the map's projection in each frame, so the two
 * canvases move as one.
 */
import type { CustomLayerInterface, CustomRenderMethodInput, Map as MlMap } from 'maplibre-gl';
import { rampColors } from '~/lib/ramp';
import { createBusyTiles, type BusyTiles, type DotsShown, type TilePlace } from './busyTiles';
import { dotRadiusAt } from './dotLayer';
import { FIRST_GLOW_STEP } from './dotScale';
import { BUSY_DOT_NUMBERS, type GlowDraw, type GlowScreen } from './glowScreen';
import { parseHexColour, type Rgb } from './hexValueLayer';

export const GLOW_LAYER = 'dots-glow';

/** How many times brighter than the screen's white each glowing colour's light is, the busiest last. */
const TIMES_BRIGHTER = [1.6, 3, 6] as const;
/** How far the glow reaches: so many times the dot's radius, and a little more, in px. */
const GLOW_REACH = 2.5;
const GLOW_MARGIN_PX = 1;
/** Coarser tiles tried in place of one not in yet. */
const MOST_COARSER = 3;

/** What to draw. */
export interface GlowLook extends DotsShown {
  /** The zoom of the tiles the map's dots are from. */
  tileZoom: number;
}

/** A tile's dots on the graphics card; no buffer for a tile with no busy ones. */
interface KeptDots {
  buffer: GPUBuffer | null;
  count: number;
}

type PlacedTile = TilePlace & { wrap: number };

/** The glow on a map. */
export interface Glow {
  layer: CustomLayerInterface;
  /** Takes the ramp's colours again. */
  paint: () => void;
}

/** A colour's numbers rise with the root of its light: about this one, on screens. */
const GAMMA = 2.2;

/** The glowing colours of the ramp in use, where 1 is white and more is brighter. */
export function glowTints(): Rgb[] {
  const colours = rampColors().slice(FIRST_GLOW_STEP).map(parseHexColour);
  return colours.map(([red, green, blue], index) => {
    const times = TIMES_BRIGHTER[index]! ** (1 / GAMMA);
    return [red * times, green * times, blue * times];
  });
}

const coarser = ({ z, x, y, wrap }: PlacedTile): PlacedTile => ({ z: z - 1, x: x >> 1, y: y >> 1, wrap });

const finer = ({ z, x, y, wrap }: PlacedTile): PlacedTile[] =>
  [0, 1, 2, 3].map((corner) => ({ z: z + 1, x: x * 2 + (corner % 2), y: y * 2 + (corner >> 1), wrap }));

/** What to draw for a tile: itself, or until it is in, the coarser or finer ones that are, as MapLibre does. */
function readyFor(tile: PlacedTile, tiles: BusyTiles<KeptDots>): PlacedTile[] {
  let candidate = tile;
  for (let step = 0; step <= MOST_COARSER && candidate.z >= 0; step++) {
    if (tiles.get(candidate)) return [candidate];
    candidate = coarser(candidate);
  }
  return finer(tile).filter((child) => tiles.get(child));
}

/** The tiles in view at a zoom, each one asked for. */
function tilesInView(map: MlMap, tileZoom: number, tiles: BusyTiles<KeptDots>): PlacedTile[] {
  // A tile size this small asks for finer tiles than there are, so all of them come at the most zoom allowed.
  const inView = map.coveringTiles({ tileSize: 1, maxzoom: tileZoom });
  const ready = new Map<string, PlacedTile>();
  for (const { canonical, wrap } of inView) {
    const tile = { z: canonical.z, x: canonical.x, y: canonical.y, wrap };
    tiles.load(tile);
    for (const drawn of readyFor(tile, tiles)) ready.set(`${wrap}/${drawn.z}/${drawn.x}/${drawn.y}`, drawn);
  }
  return [...ready.values()];
}

/** Each tile's dots, where they go in this frame and how large they are. */
function drawsFor(
  map: MlMap,
  { placed, tiles, input }: { placed: PlacedTile[]; tiles: BusyTiles<KeptDots>; input: CustomRenderMethodInput },
): GlowDraw[] {
  const pixelRatio = map.getPixelRatio();
  return placed.flatMap(({ wrap, ...canonical }) => {
    const { buffer, count } = tiles.get(canonical)!;
    if (!buffer) return [];
    const radius = dotRadiusAt(map.getZoom(), canonical.z);
    const projection = input.getProjectionData({ tileID: { wrap, canonical }, applyGlobeMatrix: true });
    const glowRadius = (radius * GLOW_REACH + GLOW_MARGIN_PX) * pixelRatio;
    return [{ dots: buffer, count, projection, dotRadius: radius * pixelRatio, glowRadius }];
  });
}

/**
 * Makes the glow for a map, to add as a layer.
 * @param screen Where it is drawn: over the map while the layer is on it.
 * @param look Gives what to draw, asked in every frame; null for nothing.
 */
export function createGlow(map: MlMap, screen: GlowScreen, look: () => GlowLook | null): Glow {
  let tints = glowTints();
  let shown = '';
  let tiles: BusyTiles<KeptDots> | undefined;

  const keep = (dots: Float32Array<ArrayBuffer>): KeptDots => {
    const count = dots.length / BUSY_DOT_NUMBERS;
    return { buffer: count > 0 ? screen.keep(dots) : null, count };
  };
  const tilesOf = ({ name, share }: DotsShown): BusyTiles<KeptDots> => {
    if (tiles && shown === name) return tiles;
    shown = name;
    const onLoad = () => map.triggerRepaint();
    tiles = createBusyTiles({ name, share }, { keep, drop: ({ buffer }) => buffer?.destroy(), onLoad });
    return tiles;
  };

  const layer: CustomLayerInterface = {
    id: GLOW_LAYER,
    type: 'custom',
    renderingMode: '2d',
    onAdd: () => void map.getCanvasContainer().append(screen.canvas),
    onRemove: () => screen.canvas.remove(),
    render(_gl, input) {
      const { width, height } = map.getCanvas();
      const asked = look();
      const current = asked && tilesOf(asked);
      const placed = current ? tilesInView(map, asked.tileZoom, current) : [];
      const draws = current ? drawsFor(map, { placed, tiles: current, input }) : [];
      screen.draw(draws, { width, height, isGlobe: input.shaderData.define.includes('GLOBE'), tints });
    },
  };

  return {
    layer,
    paint() {
      tints = glowTints();
      map.triggerRepaint();
    },
  };
}
