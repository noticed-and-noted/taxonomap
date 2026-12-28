/**
 * The HDR mode's dots on the map. They are a MapLibre layer, which gets them the map's projection in each frame, but are
 * drawn on a canvas under the map (screen.ts): the layer moves what the map has drawn so far onto that canvas, adds the
 * dots' light, and leaves the map's own canvas clear for the names and selections that MapLibre draws next.
 */
import type { CustomLayerInterface, CustomRenderMethodInput, Map as MlMap } from 'maplibre-gl';
import type { HdrLook } from '~/stores/hdr-look';
import { dotRadiusAt } from '../dotLayer';
import type { PolarDot } from '../dotTiles';
import { dotZoomOf } from '../dotZoom';
import type { Projection, TileDraw } from './dotPass';
import { HDR_LAYER } from './layerId';
import { peakRecords } from './lights';
import { DOT_NUMBERS, worldDots } from './readDots';
import { globeRim } from './rim';
import type { HdrFrame, HdrScreen } from './screen';
import { createHdrTiles, type HdrTiles, type TilePlace } from './tiles';

/** Coarser tiles tried in place of one not in yet. */
const MOST_COARSER = 3;
/** The most dots of a tile with a flare, and how near the brightest they must be, as a share of the way there. */
const MOST_FLARES = 3;
const FLARES_FROM = 0.74;
const FLARE_PX = 26;
/** The share of its light by which a dot shimmers. */
const TWINKLE = 0.3;
const AIR_LIGHT = 0.4;
/** A trail loses half its light in this long, and is drawn until too dark to see. */
const TRAIL_HALF_MS = 110;
const TRAIL_MS = 1_400;
const SECOND_MS = 1_000;
const WORLD: TilePlace = { z: 0, x: 0, y: 0 };

/** What to draw. */
export interface HdrView {
  /** The set of dots, by the name its files have, and its share of all the records. */
  name: string;
  share: number;
  /** The zoom of the tiles the map's dots are from. */
  tileZoom: number;
  poles: readonly PolarDot[];
  /** The light by records (lights.ts). */
  lights: Float32Array<ArrayBuffer>;
  look: HdrLook;
  /** What shows round the globe, where 1 is white. */
  space: readonly [number, number, number];
}

/** A tile's dots on the graphics card; no buffer for a tile with none. */
interface KeptDots {
  buffer: GPUBuffer | null;
  count: number;
  /** The records of the busiest few, as powers of two. */
  busiest: number[];
}

type PlacedTile = TilePlace & { wrap: number };

const coarser = ({ z, x, y, wrap }: PlacedTile): PlacedTile => ({ z: z - 1, x: x >> 1, y: y >> 1, wrap });

const finer = ({ z, x, y, wrap }: PlacedTile): PlacedTile[] =>
  [0, 1, 2, 3].map((corner) => ({ z: z + 1, x: x * 2 + (corner % 2), y: y * 2 + (corner >> 1), wrap }));

/** What to draw for a tile: itself, or until it is in, the coarser or finer ones that are, as MapLibre does. */
function readyFor(tile: PlacedTile, tiles: HdrTiles<KeptDots>): PlacedTile[] {
  let candidate = tile;
  for (let step = 0; step <= MOST_COARSER && candidate.z >= 0; step++) {
    if (tiles.get(candidate)) return [candidate];
    candidate = coarser(candidate);
  }
  return finer(tile).filter((child) => tiles.get(child));
}

/** The tiles in view at a zoom, each one asked for. */
function tilesInView(map: MlMap, tileZoom: number, tiles: HdrTiles<KeptDots>): PlacedTile[] {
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

/** The records of some dots, as powers of two. */
function sizesOf(dots: Float32Array): number[] {
  const sizes: number[] = [];
  for (let at = DOT_NUMBERS - 1; at < dots.length; at += DOT_NUMBERS) sizes.push(dots[at]!);
  return sizes;
}

/** Keeps the dots of the set in view on the graphics card, until another set takes its place. */
function createDotStore(map: MlMap, screen: HdrScreen) {
  let shown: string | undefined;
  let tiles: HdrTiles<KeptDots> | undefined;
  let polar: KeptDots | undefined;

  const keep = (dots: Float32Array<ArrayBuffer>): KeptDots => {
    const count = dots.length / DOT_NUMBERS;
    const busiest = sizesOf(dots.subarray(-MOST_FLARES * DOT_NUMBERS));
    return { buffer: count > 0 ? screen.keep(dots) : null, count, busiest };
  };
  const drop = ({ buffer }: KeptDots) => buffer?.destroy();
  const clear = () => {
    tiles?.clear();
    if (polar) drop(polar);
    shown = undefined;
  };

  return {
    of({ name, poles }: HdrView) {
      if (!tiles || !polar || shown !== name) {
        clear();
        shown = name;
        tiles = createHdrTiles(name, { keep, drop, onLoad: () => map.triggerRepaint() });
        polar = keep(worldDots(poles));
      }
      return { tiles, polar };
    },
    clear,
  };
}

/** Each tile's dots, where they go in this frame and how large they are. */
function drawsFor(map: MlMap, store: ReturnType<typeof createDotStore>, view: HdrView, input: CustomRenderMethodInput) {
  const pixelRatio = map.getPixelRatio();
  // Not the map's own zoom, which falls as a globe is centred nearer a pole: the dots would shrink away to nothing.
  const dotZoom = dotZoomOf(map);
  const { tiles, polar } = store.of(view);
  const placed = tilesInView(map, view.tileZoom, tiles);
  const drawOf = ({ buffer, count, busiest }: KeptDots, projection: Projection, tileZoom: number): TileDraw[] => {
    if (!buffer) return [];
    const logPeak = Math.log2(peakRecords(tileZoom, view.share));
    const flares = view.look.hasFlares ? busiest.filter((size) => size >= logPeak * FLARES_FROM).length : 0;
    const dotRadius = dotRadiusAt(dotZoom, tileZoom) * pixelRatio;
    return [{ dots: buffer, count, flares, projection, dotRadius, logPeak }];
  };
  const projectionOf = ({ wrap, ...canonical }: PlacedTile) =>
    input.getProjectionData({ tileID: { wrap, canonical }, applyGlobeMatrix: true });
  const draws = placed.flatMap((tile) => drawOf(tiles.get(tile)!, projectionOf(tile), tile.z));
  tiles.trim(placed.length);
  // The flat map ends before the poles.
  if (isGlobeIn(input)) draws.push(...drawOf(polar, projectionOf({ ...WORLD, wrap: 0 }), view.tileZoom));
  return draws;
}

const isGlobeIn = ({ shaderData }: CustomRenderMethodInput) => shaderData.define.includes('GLOBE');

/** A frame of the look, but for what changes with time. */
function frameFor(map: MlMap, { look, lights, space }: HdrView, input: CustomRenderMethodInput) {
  const { width, height } = map.getCanvas();
  const isGlobe = isGlobeIn(input);
  const world = input.getProjectionData({ tileID: { wrap: 0, canonical: WORLD }, applyGlobeMatrix: true });
  const rim = isGlobe ? globeRim(world, width, height) : { x: 0, y: 0, radius: 0 };
  return {
    width,
    height,
    isGlobe,
    lights,
    flareRadius: FLARE_PX * map.getPixelRatio(),
    twinkle: look.hasTwinkle ? TWINKLE : 0,
    spread: look.hasBloom ? look.spread : null,
    rim: { ...rim, light: isGlobe && look.hasAtmosphere ? AIR_LIGHT * look.strength : 0 },
    space,
  };
}

/** What a map frame leaves to draw, and to draw again as dots twinkle and trails fade between map frames. */
interface Scene {
  draws: TileDraw[];
  frame: Omit<HdrFrame, 'seconds' | 'trail'>;
  look: HdrLook;
}

/** Draws scenes, and keeps drawing the last while something in it moves. */
function createPlayer(screen: HdrScreen) {
  let request = 0;
  let drawnAt = 0;
  let fadesUntil = 0;

  const draw = (scene: Scene) => {
    const { draws, frame, look } = scene;
    const now = performance.now();
    const trail = look.hasTrails && drawnAt > 0 ? 0.5 ** ((now - drawnAt) / TRAIL_HALF_MS) : 0;
    drawnAt = now;
    screen.draw(draws, { ...frame, seconds: now / SECOND_MS, trail });
    cancelAnimationFrame(request);
    const isMoving = look.hasTwinkle || (look.hasTrails && now < fadesUntil);
    if (isMoving) request = requestAnimationFrame(() => draw(scene));
  };

  return {
    show(scene: Scene) {
      fadesUntil = performance.now() + TRAIL_MS;
      draw(scene);
    },
    stop() {
      cancelAnimationFrame(request);
      drawnAt = 0;
    },
  };
}

/** Clears the map's canvas, for MapLibre to draw the rest of the frame on. */
function clearCanvas(gl: WebGL2RenderingContext | WebGLRenderingContext): void {
  gl.disable(gl.SCISSOR_TEST);
  gl.colorMask(true, true, true, true);
  gl.clearColor(0, 0, 0, 0);
  gl.clear(gl.COLOR_BUFFER_BIT);
}

/**
 * Makes the HDR mode's layer for a map.
 * @param screen Where it is drawn: under the map while the layer is on it.
 * @param viewNow Gives what to draw, asked in every frame; null for nothing.
 */
export function createHdrLayer(map: MlMap, screen: HdrScreen, viewNow: () => HdrView | null): CustomLayerInterface {
  const store = createDotStore(map, screen);
  const player = createPlayer(screen);
  return {
    id: HDR_LAYER,
    type: 'custom',
    renderingMode: '2d',
    onAdd: () => map.getCanvasContainer().prepend(screen.canvas),
    onRemove() {
      player.stop();
      store.clear();
      screen.canvas.remove();
    },
    render(gl, input) {
      const view = viewNow();
      if (!view) return;
      screen.copyMap(map.getCanvas());
      clearCanvas(gl);
      player.show({ draws: drawsFor(map, store, view, input), frame: frameFor(map, view, input), look: view.look });
    },
  };
}
