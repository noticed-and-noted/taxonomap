/** Trading the map's two sets of hexes: the next loads unseen, then takes the last one's place in one go. */
import type { Map as MlMap } from 'maplibre-gl';
import { answerHexTile, HexSource, type HexSet } from '~/lib/map/hexSource';
import { HEX_SLOTS, hexSourceSpec, setHexesVisible, shownHexSlot, type HexSlot } from '~/lib/map/style';

const [FIRST, SECOND] = HEX_SLOTS;
const OPACITY = 0.7;
const COARSE: HexSet = { filter: 'birds', level: 4 };
const FINE: HexSet = { filter: 'birds', level: 5 };
const COARSEST: HexSet = { filter: 'birds', level: 2 };

interface FakeLayer {
  source: string;
  paint: Record<string, unknown>;
  layout: Record<string, unknown>;
  filter?: unknown;
}

/** A stand-in map that keeps its sources and layers, and fires events by hand. */
function fakeMap() {
  const sources = new Map<string, { tiles?: string[] }>();
  const layers = new Map<string, FakeLayer>();
  const handlers = new Map<string, (event: unknown) => void>();
  const loaded = new Set<string>();
  const refreshTiles = vi.fn();
  const map = {
    on: (type: string, handler: (event: unknown) => void) => handlers.set(type, handler),
    off: (type: string) => handlers.delete(type),
    getSource: (id: string) => sources.get(id),
    getLayer: (id: string) => layers.get(id),
    addSource: (id: string, source: { tiles?: string[] }) => sources.set(id, source),
    addLayer: (layer: FakeLayer & { id: string }) => layers.set(layer.id, layer),
    removeSource: (id: string) => sources.delete(id),
    removeLayer: (id: string) => layers.delete(id),
    getFilter: (id: string) => layers.get(id)!.filter,
    getPaintProperty: (id: string, name: string) => layers.get(id)!.paint[name],
    setPaintProperty: (id: string, name: string, value: unknown) => (layers.get(id)!.paint[name] = value),
    getLayoutProperty: (id: string, name: string) => layers.get(id)!.layout[name],
    setLayoutProperty: (id: string, name: string, value: unknown) => (layers.get(id)!.layout[name] = value),
    isSourceLoaded: (id: string) => loaded.has(id),
    refreshTiles,
  } as unknown as MlMap;
  /** Puts in a style whose first slot shows these tiles. */
  function loadStyle(tiles: string[] = []) {
    sources.clear();
    layers.clear();
    sources.set(FIRST.source, { tiles });
    layers.set(FIRST.layer, {
      source: FIRST.source,
      paint: { 'fill-color': 'green', 'fill-opacity': OPACITY },
      layout: { visibility: 'visible' },
      filter: ['has', 'total'],
    });
    handlers.get('style.load')?.({});
  }
  /** Tells of a tile of a source coming in, as MapLibre does, while others are on their way. */
  function tileIn(sourceId: string, canonical: { x: number; y: number; z: number }) {
    handlers.get('sourcedata')?.({ sourceId, coord: { canonical } });
  }
  function finishLoading(sourceId: string) {
    loaded.add(sourceId);
    handlers.get('sourcedata')?.({ sourceId });
  }
  return { map, sources, layers, handlers, refreshTiles, loadStyle, finishLoading, tileIn };
}

/** A hex source on a fake map. */
function setUp({ hasStyle = true } = {}) {
  const fake = fakeMap();
  const build = vi.fn(async () => ({ bytes: new ArrayBuffer(3), isComplete: true }));
  const onSettled = vi.fn();
  const levelInView = vi.fn(() => 0);
  const hexes = new HexSource(fake.map, { build, levelInView, onSettled });
  if (hasStyle) fake.loadStyle();
  onSettled.mockClear();
  return { ...fake, hexes, build, levelInView, onSettled };
}

const visibilityOf = (layers: Map<string, FakeLayer>, id: string) => layers.get(id)!.layout['visibility'];

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('HexSource', () => {
  it('loads a set unseen, looking as the shown one does, then swaps the two', () => {
    const { map, layers, hexes, finishLoading, onSettled } = setUp();
    hexes.show(COARSE);
    expect(layers.get(SECOND.layer)).toMatchObject({
      paint: { 'fill-color': 'green', 'fill-opacity': 0 },
      layout: { visibility: 'visible' },
      filter: ['has', 'total'],
    });
    expect(shownHexSlot(map)).toBe(FIRST);
    expect(hexes.isShown(COARSE)).toBe(false);
    finishLoading('another');
    expect(onSettled).not.toHaveBeenCalled();

    finishLoading(SECOND.source);
    expect(shownHexSlot(map)).toBe(SECOND);
    expect(layers.get(SECOND.layer)!.paint['fill-opacity']).toBe(OPACITY);
    expect(visibilityOf(layers, FIRST.layer)).toBe('none');
    expect(hexes.isShown(COARSE)).toBe(true);
    expect(onSettled).toHaveBeenCalledOnce();
  });

  /** Has MapLibre ask for a tile of the set being loaded, and take it in. */
  async function loadTile({ hexes, tileIn }: ReturnType<typeof setUp>, setId: number, slot: HexSlot = SECOND) {
    await hexes.build(setId, 3, { x: 1, y: 2 });
    tileIn(slot.source, { x: 1, y: 2, z: 3 });
  }

  it('shows a set still loading after a second as it is, once it has any cells', async () => {
    const setup = setUp();
    const { hexes, build } = setup;
    hexes.show(COARSE);
    build.mockResolvedValueOnce({ bytes: new ArrayBuffer(0), isComplete: false });
    await loadTile(setup, 0);
    vi.advanceTimersByTime(1000);
    expect(hexes.isShown(COARSE)).toBe(false);
    await loadTile(setup, 0);
    vi.advanceTimersByTime(1000);
    expect(hexes.isShown(COARSE)).toBe(true);
  });

  it('shows a finer set only whole, as the one shown covers its view', async () => {
    const setup = setUp();
    const { hexes, finishLoading } = setup;
    hexes.show(COARSE);
    finishLoading(SECOND.source);
    hexes.show(FINE);
    await loadTile(setup, 1, FIRST);
    vi.advanceTimersByTime(3000);
    expect(hexes.isShown(FINE)).toBe(false);
    finishLoading(FIRST.source);
    expect(hexes.isShown(FINE)).toBe(true);
  });

  it('shows a set whose last tile left the view, which MapLibre doesn’t tell of', () => {
    const { map, hexes, handlers } = setUp();
    handlers.get('render')?.({});
    hexes.show(COARSE);
    map.isSourceLoaded = () => true;
    handlers.get('render')?.({});
    expect(hexes.isShown(COARSE)).toBe(true);
  });

  it('builds a tile again once it is in when more of its cells came while it was on its way', async () => {
    const { hexes, finishLoading, refreshTiles, tileIn } = setUp();
    const tile = { x: 2, y: 3, z: 3 };
    tileIn(FIRST.source, tile);
    hexes.show(COARSE);
    finishLoading(SECOND.source);
    await hexes.build(0, 3, tile);
    hexes.refresh(COARSE, [{ x: 4, y: 6 }]);
    refreshTiles.mockClear();
    tileIn(SECOND.source, tile);
    expect(refreshTiles).toHaveBeenCalledExactlyOnceWith(SECOND.source, [tile]);
    tileIn(SECOND.source, tile);
    expect(refreshTiles).toHaveBeenCalledOnce();
  });

  it('lets a set that is loading take its place before the next one', () => {
    const { hexes, finishLoading } = setUp();
    hexes.show(COARSE);
    hexes.show(FINE);
    finishLoading(SECOND.source);
    expect(hexes.isShown(COARSE)).toBe(true);
    hexes.show(FINE);
    finishLoading(FIRST.source);
    expect(hexes.isShown(FINE)).toBe(true);
  });

  it('keeps a set loaded ahead of a zoom out unseen until the view calls for it', async () => {
    const setup = setUp();
    const { hexes, finishLoading, handlers, levelInView } = setup;
    hexes.show(FINE);
    finishLoading(SECOND.source);
    levelInView.mockReturnValue(FINE.level);
    hexes.show(COARSE);
    await loadTile(setup, 1, FIRST);
    finishLoading(FIRST.source);
    vi.advanceTimersByTime(1000);
    expect(hexes.isShown(FINE)).toBe(true);
    levelInView.mockReturnValue(COARSE.level);
    handlers.get('render')?.({});
    expect(hexes.isShown(COARSE)).toBe(true);
  });

  it('gives up a set the zoom out stops short of', () => {
    const { hexes, finishLoading, levelInView } = setUp();
    hexes.show(FINE);
    finishLoading(SECOND.source);
    levelInView.mockReturnValue(COARSE.level);
    hexes.show(COARSEST);
    hexes.show(COARSE);
    finishLoading(FIRST.source);
    expect(hexes.isShown(COARSE)).toBe(true);
  });

  it('gives up a set the zoom out has passed for a coarser one, but not for another filter’s', () => {
    const { hexes, finishLoading, levelInView } = setUp();
    levelInView.mockReturnValue(COARSEST.level);
    hexes.show(COARSE);
    hexes.show(COARSEST);
    hexes.show({ filter: 'moths', level: 0 });
    finishLoading(SECOND.source);
    expect(hexes.isShown(COARSEST)).toBe(true);
  });

  it('drops a set still loading once the one shown is wanted again', () => {
    const { layers, hexes, finishLoading } = setUp();
    hexes.show(COARSE);
    finishLoading(SECOND.source);
    hexes.show(FINE);
    hexes.show(COARSE);
    finishLoading(FIRST.source);
    vi.advanceTimersByTime(1000);
    expect(hexes.isShown(COARSE)).toBe(true);
    expect(visibilityOf(layers, FIRST.layer)).toBe('none');
  });

  it('has nothing to drop when the set shown is asked for again', () => {
    const { layers, hexes, finishLoading } = setUp();
    hexes.show(COARSE);
    finishLoading(SECOND.source);
    hexes.show(COARSE);
    expect(visibilityOf(layers, SECOND.layer)).toBe('visible');
  });

  it('leaves the map alone when its style goes while a set loads', () => {
    const { map, layers, hexes, onSettled } = setUp();
    hexes.show(COARSE);
    map.removeLayer(SECOND.layer);
    vi.advanceTimersByTime(1000);
    expect(layers.get(FIRST.layer)!.paint['fill-opacity']).toBe(OPACITY);
    expect(onSettled).not.toHaveBeenCalled();
  });

  it('stays hidden when Spread’s cells came up while a set loaded', () => {
    const { map, layers, hexes, finishLoading } = setUp();
    hexes.show(COARSE);
    setHexesVisible(map, false);
    finishLoading(SECOND.source);
    expect(shownHexSlot(map)).toBe(SECOND);
    expect(visibilityOf(layers, SECOND.layer)).toBe('none');
  });

  it('asks nothing of a map with no style, then keeps the set a new style was built with', () => {
    const { sources, hexes, loadStyle, onSettled, finishLoading } = setUp({ hasStyle: false });
    hexes.show(COARSE);
    expect(sources.size).toBe(0);
    expect(hexes.tiles()).toBeNull();
    loadStyle();
    expect(onSettled).toHaveBeenCalledOnce();
    hexes.show(COARSE);
    finishLoading(SECOND.source);
    const { url, level } = hexes.tiles()!;
    expect(level).toBe(4);
    loadStyle([url]);
    expect(hexes.isShown(COARSE)).toBe(true);
    loadStyle(['hexes://0/0/{z}/{x}/{y}']);
    expect(hexes.isShown(COARSE)).toBe(false);
  });

  it('builds again the drawn tiles over grid tiles that changed, at every zoom they are drawn from', () => {
    const { hexes, finishLoading, refreshTiles } = setUp();
    const changed = [
      { x: 4, y: 6 },
      { x: 5, y: 6 },
    ];
    hexes.refresh(COARSE, changed);
    expect(refreshTiles).not.toHaveBeenCalled();
    hexes.show(COARSE);
    hexes.refresh(COARSE, changed);
    expect(refreshTiles).toHaveBeenCalledWith(SECOND.source, [
      { x: 4, y: 6, z: 4 },
      { x: 2, y: 3, z: 3 },
      { x: 1, y: 1, z: 2 },
      { x: 0, y: 0, z: 1 },
      { x: 0, y: 0, z: 0 },
      { x: 5, y: 6, z: 4 },
    ]);
    finishLoading(SECOND.source);
    refreshTiles.mockClear();
    hexes.refresh(COARSE, []);
    expect(refreshTiles).not.toHaveBeenCalled();
  });
});

describe('answerHexTile', () => {
  const NOW = Date.UTC(2026, 0, 1);

  it('builds the tile its URL names, and has an incomplete one asked for again soon', async () => {
    vi.setSystemTime(NOW);
    const { hexes, build } = setUp();
    hexes.show(COARSE);
    const url = hexes.tiles()!.url.replace('{z}/{x}/{y}', '3/2/1');
    const complete = await answerHexTile({ url });
    expect(build).toHaveBeenCalledWith(COARSE, 3, { x: 2, y: 1 });
    expect(complete.data.byteLength).toBe(3);
    expect(Date.parse(complete.expires) - NOW).toBeGreaterThan(3600_000);
    build.mockResolvedValue({ bytes: new ArrayBuffer(3), isComplete: false });
    expect(Date.parse((await answerHexTile({ url })).expires) - NOW).toBe(2000);
  });

  it('answers with an empty tile once the map has gone', async () => {
    const { hexes, handlers } = setUp();
    hexes.show(COARSE);
    const url = hexes.tiles()!.url.replace('{z}/{x}/{y}', '3/2/1');
    hexes.destroy();
    expect(handlers.size).toBe(0);
    expect((await answerHexTile({ url })).data.byteLength).toBe(0);
  });
});

describe('hexSourceSpec', () => {
  it('has no tiles finer than the world’s one at the coarsest level', () => {
    expect(hexSourceSpec({ url: 'x', level: 0 }).maxzoom).toBe(0);
  });
});
