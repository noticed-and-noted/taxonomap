// @vitest-environment jsdom
/** The layer of the dots' light: which tiles it draws and how, and what it leaves on the map. */
import type { CustomRenderMethodInput, Map as MlMap } from 'maplibre-gl';
import type { TileDraw } from '~/lib/map/hdr/dotPass';
import { createHdrLayer, type HdrView } from '~/lib/map/hdr/layer';
import { zoomDrop } from '~/lib/map/occGrid';
import type { HdrFrame, HdrScreen } from '~/lib/map/hdr/screen';
import { DEFAULT_DOT_LOOK, type DotLook } from '~/stores/dot-look';

/** The tiles in so far, by `z/x/y`, each with its dots' records as powers of two. */
const loaded = vi.hoisted(() => ({
  tiles: new Map<string, number[]>(),
  asked: [] as string[],
  made: [] as string[],
  trimmed: [] as number[],
  cleared: 0,
}));
vi.mock('~/lib/map/hdr/tiles', () => ({
  createHdrTiles: (name: string, { keep, drop, onLoad }: Record<string, (kept?: unknown) => unknown>) => {
    loaded.made.push(name);
    const kept = new Map<string, unknown>();
    const keyOf = ({ z, x, y }: Record<string, number>) => `${z}/${x}/${y}`;
    const get = (tile: Record<string, number>) => {
      const sizes = loaded.tiles.get(keyOf(tile));
      if (sizes === undefined) return undefined;
      const dots = Float32Array.from(sizes.flatMap((size) => [0, 0, size]));
      if (!kept.has(keyOf(tile))) kept.set(keyOf(tile), keep!(dots));
      return kept.get(keyOf(tile));
    };
    drop!({ buffer: { destroy: vi.fn() } });
    onLoad!();
    return {
      get,
      load: (tile: Record<string, number>) => loaded.asked.push(keyOf(tile)),
      trim: (used: number) => loaded.trimmed.push(used),
      clear: () => (loaded.cleared += 1),
    };
  },
}));

const VIEW: HdrView = {
  name: 'all',
  share: 1,
  tileZoom: 5,
  poles: [],
  lights: new Float32Array(4),
  look: DEFAULT_DOT_LOOK,
  space: [0, 0, 0],
};
const withLook = (look: Partial<DotLook>): HdrView => ({ ...VIEW, look: { ...DEFAULT_DOT_LOOK, ...look } });

const PLACED = { mainMatrix: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1], clippingPlane: [0, 0, 1, 0] };

function setUp(first: HdrView | null = VIEW, isPastWhite = true) {
  let view = first;
  const container = document.createElement('div');
  container.append(document.createElement('canvas'));
  const draw = vi.fn<(draws: readonly TileDraw[], frame: HdrFrame) => void>();
  const buffer = { destroy: vi.fn() };
  const screen = {
    canvas: document.createElement('canvas'),
    isPastWhite,
    draw,
    keep: () => buffer as unknown as GPUBuffer,
    copyMap: vi.fn(),
    close: vi.fn(),
  } satisfies HdrScreen;
  const map = {
    getCanvasContainer: () => container,
    getCanvas: () => ({ width: 800, height: 600 }),
    coveringTiles: vi.fn(() => [{ canonical: { z: 5, x: 15, y: 10 }, wrap: 0 }]),
    getPixelRatio: () => 2,
    getZoom: vi.fn(() => 5),
    getCenter: vi.fn(() => ({ lng: 0, lat: 0 })),
    getContainer: () => ({ clientWidth: 800, clientHeight: 600 }),
    triggerRepaint: vi.fn(),
  };
  const layer = createHdrLayer(map as unknown as MlMap, screen, () => view);
  const gl = { disable: vi.fn(), colorMask: vi.fn(), clearColor: vi.fn(), clear: vi.fn() };
  const getProjectionData = vi.fn((params: object) => ({ ...params, ...PLACED }));
  const render = (define = '#define GLOBE') => {
    const input = { shaderData: { define }, getProjectionData } as unknown as CustomRenderMethodInput;
    layer.render(gl as unknown as WebGL2RenderingContext, input);
    return draw.mock.lastCall!;
  };
  const tilesDrawn = () =>
    render()[0].map(({ projection }) => {
      const { z, x, y } = (projection as unknown as { tileID: { canonical: Record<string, number> } }).tileID.canonical;
      return `${z}/${x}/${y}`;
    });
  const show = (next: HdrView | null) => (view = next);
  const change = (name: 'onAdd' | 'onRemove') => layer[name]!(map as unknown as MlMap, gl as never);
  return { buffer, change, container, draw, gl, map, render, screen, show, tilesDrawn };
}

beforeEach(() => {
  loaded.tiles.clear();
  loaded.asked.length = 0;
  loaded.made.length = 0;
  loaded.trimmed.length = 0;
  loaded.cleared = 0;
});

it('puts its canvas under the map’s, and takes it off with all it kept', () => {
  const { buffer, change, container, render, screen } = setUp();
  change('onAdd');
  expect(container.firstChild).toBe(screen.canvas);
  change('onRemove');
  expect(container.children).toHaveLength(1);
  expect(loaded.cleared).toBe(0);
  render();
  change('onRemove');
  expect(loaded.cleared).toBe(1);
  expect(buffer.destroy).not.toHaveBeenCalled();
});

it('moves what the map has drawn onto its own canvas, leaving the map’s clear', () => {
  const { gl, map, render, screen } = setUp();
  render();
  expect(screen.copyMap).toHaveBeenCalledWith(map.getCanvas());
  expect(gl.clearColor).toHaveBeenCalledWith(0, 0, 0, 0);
  expect(gl.clear).toHaveBeenCalledOnce();
});

it('leaves the map as it is with nothing to draw', () => {
  const { draw, gl, render } = setUp(null);
  render();
  expect(gl.clear).not.toHaveBeenCalled();
  expect(draw).not.toHaveBeenCalled();
});

it('draws the tiles of the dots’ own zoom, at the screen’s own pixels', () => {
  const { map, render } = setUp();
  loaded.tiles.set('5/15/10', [0, 3, 19]);
  const [draws, frame] = render();
  expect(map.coveringTiles).toHaveBeenCalledWith({ tileSize: 1, maxzoom: 5 });
  expect(loaded.asked).toEqual(['5/15/10']);
  expect(draws).toEqual([expect.objectContaining({ count: 3, dotRadius: 2.5 })]);
  expect(draws[0]!.logPeak).toBeCloseTo(Math.log2(500_000));
  expect(frame).toMatchObject({ width: 800, height: 600, isGlobe: true, isHdr: true, bloom: 0.1, brightness: 1 });
  expect(loaded.trimmed).toEqual([1]);
  expect(render('')[1]).toMatchObject({ isGlobe: false });
});

it('keeps the dots’ size as a globe seen whole turns to a pole, where the map’s own zoom falls', () => {
  const { map, render } = setUp({ ...VIEW, tileZoom: 2 });
  loaded.tiles.set('5/15/10', [3]);
  const radiusAt = (lat: number) => {
    map.getCenter.mockReturnValue({ lng: 0, lat });
    map.getZoom.mockReturnValue(1 - zoomDrop(lat));
    return render()[0][0]!.dotRadius;
  };
  expect(radiusAt(70)).toBeCloseTo(radiusAt(50));
  expect(radiusAt(85)).toBeCloseTo(radiusAt(50));
});

it('draws the dots near the poles on the globe only', () => {
  const { buffer, change, render, tilesDrawn } = setUp({ ...VIEW, poles: [[0, 88, 4]] });
  expect(tilesDrawn()).toEqual(['0/0/0']);
  expect(render('')[0]).toEqual([]);
  change('onRemove');
  expect(buffer.destroy).toHaveBeenCalledOnce();
});

it('stands in coarser or finer tiles until a tile is in, and skips one with no dots', () => {
  const { tilesDrawn } = setUp();
  expect(tilesDrawn()).toEqual([]);
  loaded.tiles.set('6/30/20', [1]).set('6/31/21', [1]);
  expect(tilesDrawn()).toEqual(['6/30/20', '6/31/21']);
  loaded.tiles.set('3/3/2', [1]);
  expect(tilesDrawn()).toEqual(['3/3/2']);
  loaded.tiles.set('5/15/10', []);
  expect(tilesDrawn()).toEqual([]);
});

it('stops at the whole world’s tile', () => {
  const { map, tilesDrawn } = setUp();
  map.coveringTiles.mockReturnValue([{ canonical: { z: 0, x: 0, y: 0 }, wrap: 0 }]);
  expect(tilesDrawn()).toEqual([]);
});

it('reads another set’s tiles when the set changes', () => {
  const { render, show } = setUp();
  render();
  render();
  show({ ...VIEW, name: 'birds' });
  render();
  expect(loaded.made).toEqual(['all', 'birds']);
  expect(loaded.cleared).toBe(1);
});

it('stops at white when asked, or where the canvas can go no further', () => {
  expect(setUp(withLook({ isHdr: false })).render()[1].isHdr).toBe(false);
  expect(setUp(VIEW, false).render()[1].isHdr).toBe(false);
  expect(setUp(withLook({ bloom: 0.4, brightness: 2 })).render()[1]).toMatchObject({ bloom: 0.4, brightness: 2 });
});
