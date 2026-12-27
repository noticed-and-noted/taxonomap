// @vitest-environment jsdom
/** The glow's layer: which tiles it draws, how large and how bright. */
import type { CustomRenderMethodInput, Map as MlMap } from 'maplibre-gl';
import { createGlow, glowTints, type GlowLook } from '~/lib/map/glowLayer';
import type { GlowDraw, GlowFrame, GlowScreen } from '~/lib/map/glowScreen';

/** The tiles in so far, by `z/x/y`, each with how many busy dots it has. */
const loaded = vi.hoisted(() => ({ tiles: new Map<string, number>(), asked: [] as string[], made: [] as string[] }));
vi.mock('~/lib/map/busyTiles', () => ({
  createBusyTiles: (
    { name }: { name: string },
    { keep, drop, onLoad }: Record<string, (kept?: unknown) => unknown>,
  ) => {
    loaded.made.push(name);
    const kept = new Map<string, unknown>();
    const keyOf = ({ z, x, y }: Record<string, number>) => `${z}/${x}/${y}`;
    const get = (tile: Record<string, number>) => {
      const count = loaded.tiles.get(keyOf(tile));
      if (count === undefined) return undefined;
      if (!kept.has(keyOf(tile))) kept.set(keyOf(tile), keep!(new Float32Array(count * 3)));
      return kept.get(keyOf(tile));
    };
    const load = (tile: Record<string, number>) => loaded.asked.push(keyOf(tile));
    drop!({ buffer: null });
    drop!({ buffer: { destroy: vi.fn() } });
    onLoad!();
    return { get, load };
  },
}));

const LOOK: GlowLook = { name: 'all', share: 1, tileZoom: 5 };

function setUp(look: () => GlowLook | null = () => LOOK) {
  const container = document.createElement('div');
  const draw = vi.fn<(draws: readonly GlowDraw[], frame: GlowFrame) => void>();
  const keep = vi.fn((dots: Float32Array) => ({ size: dots.length }) as unknown as GPUBuffer);
  const screen: GlowScreen = { canvas: document.createElement('canvas'), draw, keep, close: vi.fn() };
  const map = {
    getCanvasContainer: () => container,
    getCanvas: () => ({ width: 800, height: 600 }),
    coveringTiles: vi.fn(() => [{ canonical: { z: 5, x: 15, y: 10 }, wrap: 0 }]),
    getPixelRatio: () => 2,
    getZoom: () => 5,
    triggerRepaint: vi.fn(),
  };
  const glow = createGlow(map as unknown as MlMap, screen, look);
  const getProjectionData = vi.fn((params: { tileID: { canonical: { z: number; x: number; y: number } } }) => params);
  const render = (define = '#define GLOBE') => {
    const input = { shaderData: { define }, getProjectionData } as unknown as CustomRenderMethodInput;
    glow.layer.render({} as WebGL2RenderingContext, input);
    return draw.mock.lastCall!;
  };
  const tilesDrawn = () => {
    getProjectionData.mockClear();
    render();
    return getProjectionData.mock.calls.map(([{ tileID }]) => {
      const { z, x, y } = tileID.canonical;
      return `${z}/${x}/${y}`;
    });
  };
  return { container, glow, map, render, tilesDrawn };
}

beforeEach(() => {
  loaded.tiles.clear();
  loaded.asked.length = 0;
  loaded.made.length = 0;
});

it('is brighter than white for the busiest, in the ramp’s colours', () => {
  const tints = glowTints();
  expect(tints).toHaveLength(3);
  const brightest = tints.map((tint) => Math.max(...tint));
  expect(brightest[2]).toBeGreaterThan(1.5);
  expect(brightest[0]!).toBeLessThan(brightest[1]!);
  expect(brightest[1]!).toBeLessThan(brightest[2]!);
});

it('puts its canvas over the map, and takes it off', () => {
  const { container, glow, map } = setUp();
  glow.layer.onAdd!(map as unknown as MlMap, {} as WebGL2RenderingContext);
  expect(container.children).toHaveLength(1);
  glow.layer.onRemove!(map as unknown as MlMap, {} as WebGL2RenderingContext);
  expect(container.children).toHaveLength(0);
});

it('draws the tiles of the dots’ own zoom, at the screen’s own pixels', () => {
  const { map, render } = setUp();
  loaded.tiles.set('5/15/10', 4);
  const [draws, frame] = render();
  expect(map.coveringTiles).toHaveBeenCalledWith({ tileSize: 1, maxzoom: 5 });
  expect(loaded.asked).toEqual(['5/15/10']);
  expect(draws).toEqual([expect.objectContaining({ count: 4, dotRadius: 2.5, glowRadius: 8.25 })]);
  expect(frame).toMatchObject({ width: 800, height: 600, isGlobe: true });
  expect(render('')[1].isGlobe).toBe(false);
});

it('stands in coarser or finer tiles until a tile is in, and skips one with no busy dots', () => {
  const { tilesDrawn } = setUp();
  expect(tilesDrawn()).toEqual([]);
  loaded.tiles.set('6/30/20', 1).set('6/31/21', 1);
  expect(tilesDrawn()).toEqual(['6/30/20', '6/31/21']);
  loaded.tiles.set('3/3/2', 1);
  expect(tilesDrawn()).toEqual(['3/3/2']);
  loaded.tiles.set('5/15/10', 0);
  expect(tilesDrawn()).toEqual([]);
});

it('stops at the whole world’s tile', () => {
  const { map, tilesDrawn } = setUp();
  map.coveringTiles.mockReturnValue([{ canonical: { z: 0, x: 0, y: 0 }, wrap: 0 }]);
  expect(tilesDrawn()).toEqual([]);
});

it('reads another set’s tiles when the set changes, and clears the canvas for none', () => {
  let look: GlowLook | null = LOOK;
  const { render } = setUp(() => look);
  render();
  render();
  look = { ...LOOK, name: 'birds' };
  render();
  expect(loaded.made).toEqual(['all', 'birds']);
  look = null;
  expect(render()[0]).toEqual([]);
});

it('draws again in a new ramp', () => {
  const { glow, map } = setUp();
  glow.paint();
  expect(map.triggerRepaint).toHaveBeenCalledOnce();
});
