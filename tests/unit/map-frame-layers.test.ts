/** A GIF frame's own data on the hidden map, and colouring the hex layer. */
import type { Map as MlMap } from 'maplibre-gl';
import type { OccLayerOptions } from '~/lib/map/occLayer';
import { createFrameLayers, type HexFrame } from '~/lib/map/frameLayers';
import { dotTileZoom } from '~/lib/map/dotScale';
import { EMPTY, HEX_SLOTS, hexFillColor, paintHexLayer, shareFillColor, SPREAD_LAYER } from '~/lib/map/style';

const [{ layer: HEX_LAYER }, { layer: NEXT_HEX_LAYER }] = HEX_SLOTS;

const occ = vi.hoisted(() => ({
  options: null as OccLayerOptions | null,
  made: 0,
  destroy: vi.fn(),
  cellAt: vi.fn(),
}));

vi.mock('~/lib/map/occLayer', () => ({
  createOccLayer: (_map: unknown, options: OccLayerOptions) => {
    occ.options = options;
    occ.made++;
    return { destroy: occ.destroy, cellAt: occ.cellAt, levelAt: (zoom: number) => Math.floor(zoom) };
  },
}));

const share = vi.hoisted(() => ({ showShareDots: vi.fn() }));
vi.mock('~/lib/map/shareDots', () => share);

/** A stand-in map with the spread source and both hex layers, the first of them shown. */
function fakeMap(hasHexLayer = true, centre = { lng: 0, lat: 0 }) {
  const sources = {
    spread: { setData: vi.fn() },
  };
  const map = {
    getSource: (id: keyof typeof sources) => sources[id],
    getLayer: () => (hasHexLayer ? {} : undefined),
    getPaintProperty: (id: string) => (id === HEX_LAYER ? 0.7 : 0),
    setPaintProperty: vi.fn(),
    setLayoutProperty: vi.fn(),
    setFilter: vi.fn(),
    getZoom: () => 4.5,
    getMaxZoom: () => 14,
    getCenter: () => centre,
  };
  return { map, sources, mlMap: map as unknown as MlMap };
}

const APRIL: HexFrame = {
  kind: 'hexes',
  tiles: { filter: { taxonKey: 5, months: [4] }, baseline: null },
  recordScale: 2,
  peak: null,
  minRecords: 3,
};

beforeEach(() => {
  occ.options = null;
  occ.made = 0;
  occ.destroy.mockClear();
});

describe('paintHexLayer', () => {
  it("colours counts on their level's bins, scaled, and hides hexes below the minimum", () => {
    const { map, mlMap } = fakeMap();
    paintHexLayer(mlMap, { isShare: false, recordScale: 2, peak: null, minRecords: 3 });
    expect(map.setPaintProperty).toHaveBeenCalledWith(HEX_LAYER, 'fill-color', hexFillColor(2));
    expect(map.setFilter).toHaveBeenCalledWith(HEX_LAYER, ['>=', ['get', 'total'], 3]);
    // The next set of hexes, loading unseen, is drawn the same way.
    expect(map.setPaintProperty).toHaveBeenCalledWith(NEXT_HEX_LAYER, 'fill-color', hexFillColor(2));
    expect(map.setFilter).toHaveBeenCalledWith(NEXT_HEX_LAYER, ['>=', ['get', 'total'], 3]);
  });

  it('colours plain counts unscaled when no scale is given', () => {
    const { map, mlMap } = fakeMap();
    paintHexLayer(mlMap, { isShare: false, recordScale: null, peak: null, minRecords: null });
    expect(map.setPaintProperty).toHaveBeenCalledWith(HEX_LAYER, 'fill-color', hexFillColor());
  });

  it('fits the bins to a density peak', () => {
    const { map, mlMap } = fakeMap();
    paintHexLayer(mlMap, { isShare: false, recordScale: null, peak: 1_000, minRecords: null });
    expect(map.setPaintProperty).toHaveBeenCalledWith(HEX_LAYER, 'fill-color', hexFillColor(1, 1_000));
    expect(hexFillColor(1, 1_000)).not.toEqual(hexFillColor());
  });

  it('colours shares on their own bins and draws every hex with no minimum', () => {
    const { map, mlMap } = fakeMap();
    paintHexLayer(mlMap, { isShare: true, recordScale: null, peak: null, minRecords: null });
    expect(map.setPaintProperty).toHaveBeenCalledWith(HEX_LAYER, 'fill-color', shareFillColor());
    // Not null, on which MapLibre lays out every tile again.
    expect(map.setFilter).toHaveBeenCalledWith(HEX_LAYER, undefined);
  });

  it('does nothing on a style without the hex layer', () => {
    const { map, mlMap } = fakeMap(false);
    paintHexLayer(mlMap, { isShare: false, recordScale: null, peak: null, minRecords: null });
    expect(map.setPaintProperty).not.toHaveBeenCalled();
  });
});

describe('createFrameLayers', () => {
  it("draws a Spread frame's cells", () => {
    const { sources, mlMap } = fakeMap();
    createFrameLayers(mlMap).show({ kind: 'spread', cells: EMPTY });
    expect(sources.spread.setData).toHaveBeenCalledWith(EMPTY);
    expect(occ.made).toBe(0);
  });

  it("hides the page's hexes under a Spread frame, and shows them for a month", () => {
    const { map, mlMap } = fakeMap();
    const layers = createFrameLayers(mlMap);
    layers.show({ kind: 'spread', cells: EMPTY });
    expect(map.setLayoutProperty.mock.calls).toEqual([
      [HEX_LAYER, 'visibility', 'none'],
      [SPREAD_LAYER, 'visibility', 'visible'],
    ]);
    map.setLayoutProperty.mockClear();
    layers.show(APRIL);
    expect(map.setLayoutProperty.mock.calls).toEqual([
      [HEX_LAYER, 'visibility', 'visible'],
      [SPREAD_LAYER, 'visibility', 'none'],
    ]);
  });

  it("draws a Spread frame's cells on a style without the hex layer", () => {
    const { map, sources, mlMap } = fakeMap(false);
    createFrameLayers(mlMap).show({ kind: 'spread', cells: EMPTY });
    expect(map.setLayoutProperty).not.toHaveBeenCalled();
    expect(sources.spread.setData).toHaveBeenCalledWith(EMPTY);
  });

  it("loads a month's hexes in a layer of the hidden map's own, reused for the next month", () => {
    const { map, mlMap } = fakeMap();
    const layers = createFrameLayers(mlMap);
    expect(layers.gridLevel()).toBe(0);
    layers.show(APRIL);
    expect(layers.gridLevel()).toBe(4);
    const options = occ.options!;
    expect(options.filter()).toEqual(APRIL.tiles.filter);
    expect(options.baseline!()).toBeNull();
    expect(map.setPaintProperty).toHaveBeenCalledWith(HEX_LAYER, 'fill-color', hexFillColor(2));

    // The last level's hexes stay up until the new ones land, so a new level recolours nothing.
    map.setPaintProperty.mockClear();
    options.onLevel(3);
    expect(map.setPaintProperty).not.toHaveBeenCalled();

    const onChange = vi.fn();
    const stopListening = options.listenFilter(onChange);
    const may: HexFrame = { ...APRIL, tiles: { filter: { taxonKey: 5, months: [5] }, baseline: { taxonKey: 212 } } };
    layers.show(may);
    expect(occ.made).toBe(1);
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(options.filter()).toEqual(may.tiles.filter);
    expect(map.setPaintProperty).toHaveBeenCalledWith(HEX_LAYER, 'fill-color', shareFillColor());
    stopListening();
  });

  it("finds the hex at a place once a month's hexes are shown", () => {
    const layers = createFrameLayers(fakeMap().mlMap);
    expect(layers.cellAt([1, 2])).toBeUndefined();
    layers.show(APRIL);
    occ.cellAt.mockReturnValue('hex');
    expect(layers.cellAt([1, 2])).toBe('hex');
    expect(occ.cellAt).toHaveBeenCalledWith([1, 2]);
  });

  it('holds the hexes at a grid level whatever the view, then follows the view again', () => {
    const layers = createFrameLayers(fakeMap().mlMap);
    layers.hold(6);
    layers.show(APRIL);
    const onChange = vi.fn();
    occ.options!.listenFilter(onChange);
    expect([occ.options!.heldLevel!(), layers.gridLevel()]).toEqual([6, 6]);
    layers.hold(undefined);
    expect(onChange).toHaveBeenCalledTimes(1);
    expect([occ.options!.heldLevel!(), layers.gridLevel()]).toEqual([undefined, 4]);
  });

  it('sizes the hexes for the latitude the map opened at, wherever it moves', () => {
    const centre = { lng: 0, lat: 51 };
    const layers = createFrameLayers(fakeMap(true, centre).mlMap);
    centre.lat = 70;
    layers.show(APRIL);
    expect(occ.options!.latitude).toBe(51);
  });

  it("finds the zoom nearest the map's for a grid level, the map's own when it is there already", () => {
    const layers = createFrameLayers(fakeMap().mlMap);
    expect(layers.zoomFor(6)).toBe(4.5);
    layers.show(APRIL);
    expect(layers.zoomFor(4)).toBe(4.5);
    expect(layers.zoomFor(6)).toBeCloseTo(6, 1);
    expect(layers.zoomFor(3)).toBeCloseTo(4, 1);
    expect(Math.floor(layers.zoomFor(3))).toBe(3);
  });

  it('is loading until the month is drawn, not just when its tiles are in', () => {
    const layers = createFrameLayers(fakeMap().mlMap);
    layers.show(APRIL);
    occ.options!.onProgress(0, 0);
    // Every tile cached: nothing to load, but the old month is still up until the new one is drawn.
    expect(layers.isLoading()).toBe(true);
    occ.options!.onShown!();
    expect(layers.isLoading()).toBe(false);
  });

  it('is loading while tiles are on their way, stops waiting if GBIF fails, and destroys its layer', () => {
    const { mlMap } = fakeMap();
    const layers = createFrameLayers(mlMap);
    expect(layers.isLoading()).toBe(false);
    layers.destroy();
    layers.show(APRIL);
    occ.options!.onProgress(1, 4);
    expect(layers.isLoading()).toBe(true);
    occ.options!.onFailed();
    expect(layers.isLoading()).toBe(false);
    occ.options!.onProgress(4, 4);
    expect(layers.isLoading()).toBe(false);
    layers.destroy();
    expect(occ.destroy).toHaveBeenCalledTimes(1);
  });
});

it("draws dots in the hexes' place, at the zoom of their tiles", () => {
  const { mlMap } = fakeMap();
  const layers = createFrameLayers(mlMap);
  const frame = { kind: 'dots', set: { name: 'all', share: 1, theme: 'dark' } } as const;
  layers.show(frame);
  expect(share.showShareDots).toHaveBeenCalledWith(mlMap, frame);
  expect(layers.gridLevel()).toBe(dotTileZoom(4.5));
});
