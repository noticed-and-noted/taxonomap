/**
 * The dots' light on the map. They are a MapLibre layer, which gets them the map's projection in each frame, but are
 * drawn on a canvas under the map (screen.ts): the layer moves what the map has drawn so far onto that canvas, adds the
 * dots' light, and leaves the map's own canvas clear for the names and selections that MapLibre draws next.
 */
import type { CustomLayerInterface, CustomRenderMethodInput, Map as MlMap } from 'maplibre-gl';
import type { DotLook } from '~/stores/dot-look';
import { dotRadiusAt } from '../dotLayer';
import type { PolarDot } from '../dotTiles';
import { dotZoomOf } from '../dotZoom';
import type { TileDraw } from './dotPass';
import { HDR_LAYER } from './layerId';
import { peakRecords, steadyLight } from './lights';
import { DOT_NUMBERS, worldDots } from './readDots';
import type { HdrScreen } from './screen';
import { createHdrTiles, type HdrTiles } from './tiles';
import { tilesToDraw, type DrawnTile, type PlacedTile } from './tilesToDraw';

const WORLD: PlacedTile = { z: 0, x: 0, y: 0, wrap: 0 };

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
  look: Pick<DotLook, 'isHdr' | 'bloom' | 'brightness'>;
  /** What shows round the globe, where 1 is white. */
  space: readonly [number, number, number];
}

/** A tile's dots on the graphics card; no buffer for a tile with none. */
interface KeptDots {
  buffer: GPUBuffer | null;
  count: number;
}

/** Keeps the dots of the set in view on the graphics card, until another set takes its place. */
function createDotStore(map: MlMap, screen: HdrScreen) {
  let shown: string | undefined;
  let tiles: HdrTiles<KeptDots> | undefined;
  let polar: KeptDots | undefined;

  const keep = (dots: Float32Array<ArrayBuffer>): KeptDots => {
    const count = dots.length / DOT_NUMBERS;
    return { buffer: count > 0 ? screen.keep(dots) : null, count };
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

/**
 * The zoom whose dots' size a tile's dots take. A coarser tile's would be larger, and flash as it stands in for a while,
 * unless the view was drawn from its zoom until now: then the dots keep their size until the finer ones are in.
 */
const sizeZoomOf = (zoom: number, viewZoom: number, lastFullZoom: number | undefined): number =>
  zoom === lastFullZoom ? zoom : Math.max(zoom, viewZoom);

/** Works out each tile's dots, where they go in a frame and how large they are. */
function createDraws(map: MlMap, store: ReturnType<typeof createDotStore>) {
  /** The zoom of the last view with every tile in. */
  let lastFullZoom: number | undefined;

  return (view: HdrView, input: CustomRenderMethodInput): TileDraw[] => {
    const pixelRatio = map.getPixelRatio();
    // Not the map's own zoom, which falls as a globe is centred nearer a pole: the dots would shrink away to nothing.
    const dotZoom = dotZoomOf(map);
    const { tiles, polar } = store.of(view);
    const { drawn, isFull, used } = tilesToDraw(map, view.tileZoom, tiles);
    if (isFull) lastFullZoom = view.tileZoom;
    const drawOf = ({ buffer, count }: KeptDots, { tile, area }: DrawnTile, tileZoom: number): TileDraw[] => {
      if (!buffer) return [];
      const { wrap, ...canonical } = tile;
      const projection = input.getProjectionData({ tileID: { wrap, canonical }, applyGlobeMatrix: true });
      const logPeak = Math.log2(peakRecords(tileZoom, view.share));
      const sizeZoom = sizeZoomOf(tileZoom, view.tileZoom, lastFullZoom);
      const dotRadius = dotRadiusAt(dotZoom, sizeZoom) * pixelRatio;
      const light = steadyLight(dotZoom, sizeZoom);
      return [{ dots: buffer, count, projection, area, dotRadius, logPeak, light }];
    };
    const draws = drawn.flatMap((part) => drawOf(tiles.get(part.tile)!, part, part.tile.z));
    tiles.trim(used);
    // The flat map ends before the poles.
    if (isGlobeIn(input)) draws.push(...drawOf(polar, { tile: WORLD }, view.tileZoom));
    return draws;
  };
}

const isGlobeIn = ({ shaderData }: CustomRenderMethodInput) => shaderData.define.includes('GLOBE');

/** Clears the map's canvas, for MapLibre to draw the rest of the frame on. */
function clearCanvas(gl: WebGL2RenderingContext | WebGLRenderingContext): void {
  gl.disable(gl.SCISSOR_TEST);
  gl.colorMask(true, true, true, true);
  gl.clearColor(0, 0, 0, 0);
  gl.clear(gl.COLOR_BUFFER_BIT);
}

/**
 * Makes the layer of the dots' light for a map.
 * @param screen Where it is drawn: under the map while the layer is on it.
 * @param viewNow Gives what to draw, asked in every frame; null for nothing.
 */
export function createHdrLayer(map: MlMap, screen: HdrScreen, viewNow: () => HdrView | null): CustomLayerInterface {
  const store = createDotStore(map, screen);
  const drawsFor = createDraws(map, store);
  return {
    id: HDR_LAYER,
    type: 'custom',
    renderingMode: '2d',
    onAdd: () => map.getCanvasContainer().prepend(screen.canvas),
    onRemove() {
      store.clear();
      screen.canvas.remove();
    },
    render(gl, input) {
      const view = viewNow();
      if (!view) return;
      screen.copyMap(map.getCanvas());
      clearCanvas(gl);
      const { width, height } = map.getCanvas();
      const { lights, look, space } = view;
      const light = { lights, space, bloom: look.bloom, brightness: look.brightness };
      const isHdr = look.isHdr && screen.isPastWhite;
      screen.draw(drawsFor(view, input), { width, height, isGlobe: isGlobeIn(input), isHdr, ...light });
    },
  };
}
