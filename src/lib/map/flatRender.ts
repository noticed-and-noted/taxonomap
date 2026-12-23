/**
 * Renders the share image's map in a hidden map of its own, from the share card's preview (lib/map/sharePreview.ts):
 * its flat style, and its framing scaled up to the image's size, so the image shows what the preview shows. Each
 * render shows a frame's data (lib/map/frameLayers.ts): the map as it is, or a GIF frame's month or year. A GIF reuses
 * the one hidden map for every frame; `remove` frees it (and its WebGL context) after.
 */
import type { Map as MlMap, MapOptions } from 'maplibre-gl';
import { createFrameLayers, type FrameLayers, type MapFrame } from './frameLayers';
import { HEX_MAP_OPTIONS } from './hexSource';
import { HOVER_LAYER } from './style';

/** How long to wait for the map to finish drawing before giving up. */
export const RENDER_TIMEOUT_MS = 20_000;

/** The map never finished drawing in time (a tile that hangs, say). */
export class RenderTimeoutError extends Error {
  constructor() {
    super('The map took too long to draw');
    this.name = 'RenderTimeoutError';
  }
}

export interface RenderSize {
  width: number;
  height: number;
}

/**
 * The hidden map's width in CSS px, whatever the image's: its pixel ratio makes up the rest, so the map's labels and
 * lines come out big enough to read in a phone's feed (about 390 px wide) rather than shrinking with the image.
 */
const MAP_CSS_WIDTH = 540;

/** Renders the preview's framing at a size, showing a frame's data; `remove` frees the hidden map. */
export interface FlatRenderer {
  render: (size: RenderSize, frame: MapFrame) => Promise<HTMLCanvasElement>;
  /** The grid level of the hexes last rendered (see FrameLayers). */
  gridLevel: () => number;
  remove: () => void;
}

/** The map whose style and framing the image follows: the share card's preview. */
export type FramingMap = Pick<MlMap, 'getStyle' | 'getCenter' | 'getZoom' | 'getContainer' | 'getCanvas' | 'unproject'>;
export type MapConstructor = new (options: MapOptions) => MlMap;

/** Rejects with a RenderTimeoutError if `promise` takes longer than `RENDER_TIMEOUT_MS`. */
function withTimeout<Value>(promise: Promise<Value>): Promise<Value> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => reject(new RenderTimeoutError()), RENDER_TIMEOUT_MS);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

/** Resolves at a map's next idle (all tiles in, nothing moving), asking it to draw so one comes. */
function nextIdle(map: Pick<MlMap, 'once' | 'triggerRepaint'>): Promise<void> {
  return new Promise((resolve) => {
    map.once('idle', () => resolve());
    map.triggerRepaint();
  });
}

/** The preview's view at the hidden map's width: the same centre, zoomed by how much wider that is. */
function viewFor(framing: FramingMap) {
  const zoom = framing.getZoom() + Math.log2(MAP_CSS_WIDTH / framing.getContainer().clientWidth);
  return { center: framing.getCenter(), zoom };
}

/** The preview's style without the outline of the hex under the pointer, which is no part of the image. */
function styleFor(framing: FramingMap) {
  const style = framing.getStyle();
  return { ...style, layers: style.layers.filter((layer) => layer.id !== HOVER_LAYER) };
}

/** A still map that draws each frame at once and keeps them to be copied. */
const HIDDEN_MAP_OPTIONS = {
  ...HEX_MAP_OPTIONS,
  interactive: false,
  attributionControl: false,
  renderWorldCopies: true,
  fadeDuration: 0,
  canvasContextAttributes: { preserveDrawingBuffer: true },
} as const satisfies Partial<MapOptions>;

/** A canvas holding a copy of the hidden map's pixels. */
function copyOf(source: HTMLCanvasElement): HTMLCanvasElement {
  const copy = document.createElement('canvas');
  copy.width = source.width;
  copy.height = source.height;
  copy.getContext('2d')?.drawImage(source, 0, 0);
  return copy;
}

/**
 * A renderer for the image, following the preview's style and framing.
 * @param MapClass MapLibre's Map, already loaded by the page.
 * @param heldLevel The grid level to draw the hexes at; undefined follows the image's own view.
 */
export function createFlatRenderer(MapClass: MapConstructor, framing: FramingMap, heldLevel?: number): FlatRenderer {
  const container = document.createElement('div');
  // Off screen rather than hidden, so the browser still draws it.
  container.style.cssText = 'position: fixed; left: -100000px; top: 0;';
  container.setAttribute('aria-hidden', 'true');
  document.body.append(container);
  let hidden: MlMap | null = null;
  let frameLayers: FrameLayers | null = null;

  async function draw(size: RenderSize, frame: MapFrame): Promise<HTMLCanvasElement> {
    const pixelRatio = size.width / MAP_CSS_WIDTH;
    container.style.width = `${MAP_CSS_WIDTH}px`;
    container.style.height = `${size.height / pixelRatio}px`;
    const view = viewFor(framing);
    if (hidden) {
      hidden.setPixelRatio(pixelRatio);
      hidden.jumpTo(view);
    } else {
      hidden = new MapClass({ container, style: styleFor(framing), ...view, pixelRatio, ...HIDDEN_MAP_OPTIONS });
    }
    const map = hidden;
    if (!frameLayers) {
      frameLayers = createFrameLayers(map, { isStill: true });
      frameLayers.hold(heldLevel);
    }
    frameLayers.show(frame);
    await nextIdle(map);
    // A month's hexes load after the map's own tiles, and repaint it when in, so another idle follows.
    while (frameLayers.isLoading()) await nextIdle(map);
    return copyOf(map.getCanvas());
  }

  return {
    render: (size, frame) => withTimeout(draw(size, frame)),
    gridLevel: () => frameLayers?.gridLevel() ?? 0,
    remove: () => {
      frameLayers?.destroy();
      hidden?.remove();
      container.remove();
    },
  };
}
