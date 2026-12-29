// @vitest-environment jsdom
/** The dots' source and layer on a map, and finding the dot under the pointer. */
import type { Map as MlMap } from 'maplibre-gl';
import {
  addDots,
  dotAt,
  dotRadiusAt,
  DOT_LAYER,
  DOT_SOURCE,
  paintDots,
  PICKED_DOT,
  removeDots,
  ringDot,
  sizeDotTiles,
} from '~/lib/map/dotLayer';
import { SPREAD_LAYER } from '~/lib/map/style';

/** A map with these layers, which only keeps what it is given. */
function fakeMap(layers: string[]) {
  const source = { tileSize: 512, calculateTileZoom: undefined as unknown };
  const map = {
    source,
    getSource: () => source,
    getZoom: () => 5.5,
    getLayer: (id: string) => (layers.includes(id) ? { id } : undefined),
    getLayersOrder: () => layers,
    addSource: vi.fn(),
    addLayer: vi.fn(),
    removeLayer: vi.fn(),
    removeSource: vi.fn(),
    setPaintProperty: vi.fn(),
    unproject: ([lng, lat]: [number, number]) => ({ lng, lat }),
    queryRenderedFeatures: vi.fn((): object[] => []),
  };
  return { map: map as unknown as MlMap, calls: map };
}

it('draws the dots over the other data and under the names', () => {
  const { map, calls } = fakeMap(['land', SPREAD_LAYER, 'names']);
  const tileZoom = () => 6;
  addDots(map, { name: 'birds', share: 0.6 }, tileZoom);
  expect(calls.addSource).toHaveBeenCalledWith(
    DOT_SOURCE,
    expect.objectContaining({ maxzoom: 12, tiles: ['dots://birds/{z}/{x}/{y}'] }),
  );
  expect(calls.source.tileSize).toBe(256);
  expect(calls.source.calculateTileZoom).toBe(tileZoom);
  expect(calls.addLayer).toHaveBeenCalledWith(expect.objectContaining({ id: DOT_LAYER, type: 'circle' }), 'names');
});

it('sizes the tiles for the zoom to draw, and only while the dots are on', () => {
  const { map, calls } = fakeMap([DOT_LAYER]);
  sizeDotTiles(map, 5);
  expect(calls.source.tileSize).toBe(512);
  const bare = { getSource: () => undefined } as unknown as MlMap;
  expect(() => sizeDotTiles(bare, 5)).not.toThrow();
});

it('waits for the style, and draws them once', () => {
  for (const layers of [[], [SPREAD_LAYER, DOT_LAYER]]) {
    const { map, calls } = fakeMap(layers);
    addDots(map, { name: 'all', share: 1 }, () => 6);
    expect(calls.addLayer).not.toHaveBeenCalled();
  }
});

it('colours the dots again', () => {
  const { map, calls } = fakeMap([DOT_LAYER]);
  paintDots(map, { share: 1 });
  expect(calls.setPaintProperty).toHaveBeenCalledWith(DOT_LAYER, 'circle-color', expect.any(Array));
  paintDots(map, { share: 1, ink: { plain: '#fff', strength: 0.5 } });
  expect(calls.setPaintProperty).toHaveBeenCalledWith(DOT_LAYER, 'circle-color', expect.any(Array));
  expect(calls.setPaintProperty).toHaveBeenLastCalledWith(
    DOT_LAYER,
    'circle-opacity',
    expect.arrayContaining(['*', 0.5]),
  );
});

it('hides the dots for the HDR mode’s, and shows them again', () => {
  const { map, calls } = fakeMap([DOT_LAYER]);
  paintDots(map, { share: 1, isHidden: true });
  expect(calls.setPaintProperty).toHaveBeenLastCalledWith(DOT_LAYER, 'circle-opacity', 0);
  paintDots(map, { share: 1 });
  expect(calls.setPaintProperty).toHaveBeenLastCalledWith(DOT_LAYER, 'circle-opacity', expect.any(Array));
  const hidden = fakeMap([SPREAD_LAYER]);
  addDots(hidden.map, { name: 'all', share: 1, isHidden: true }, () => 6);
  expect(hidden.calls.addLayer.mock.lastCall![0]).toMatchObject({ paint: { 'circle-opacity': 0 } });
});

it('takes the dots off', () => {
  const { map, calls } = fakeMap([DOT_LAYER]);
  removeDots(map);
  expect(calls.removeLayer).toHaveBeenCalledWith(DOT_LAYER);
  expect(calls.removeSource).toHaveBeenCalledWith(DOT_SOURCE);
});

it('leaves a map with no dots alone', () => {
  const { map, calls } = fakeMap([]);
  removeDots(map);
  paintDots(map, { share: 1 });
  expect(dotAt(map, { x: 5, y: 5 }, 'fine')).toBeNull();
  expect(calls.removeLayer).not.toHaveBeenCalled();
  expect(calls.setPaintProperty).not.toHaveBeenCalled();
});

it('finds the busiest dot in reach, further for a finger', () => {
  const { map, calls } = fakeMap([DOT_LAYER]);
  expect(dotAt(map, { x: 20, y: 20 }, 'fine')).toBeNull();
  calls.queryRenderedFeatures.mockReturnValue([
    { properties: { total: 1, zoom: 12 }, geometry: { type: 'Point', coordinates: [20, 20] } },
    { properties: { total: 40, zoom: 12 }, geometry: { type: 'Point', coordinates: [21, 22] } },
  ]);
  expect(dotAt(map, { x: 20, y: 20 }, 'coarse')).toEqual({
    records: 40,
    isPlace: true,
    point: [21, 22, 12],
  });
  const boxes = calls.queryRenderedFeatures.mock.calls.map((call) => (call as unknown[])[0]);
  expect(boxes).toEqual([
    [
      [17, 17],
      [23, 23],
    ],
    [
      [10, 10],
      [30, 30],
    ],
  ]);
  calls.queryRenderedFeatures.mockReturnValue([
    {
      properties: { total: 7, zoom: 9 },
      geometry: {
        type: 'MultiPoint',
        coordinates: [
          [40, 5],
          [19, 20],
          [23, 20],
        ],
      },
    },
  ]);
  expect(dotAt(map, { x: 20, y: 20 }, 'fine')).toEqual({ records: 7, isPlace: false, point: [19, 20, 9] });
});

it('rings the picked dot, and moves or drops the ring', () => {
  const layers = [DOT_LAYER];
  const { map, calls } = fakeMap(layers);
  ringDot(map, [-1.5, 52.5, 12]);
  expect(calls.addSource).toHaveBeenCalledWith(PICKED_DOT, {
    type: 'geojson',
    data: { type: 'Point', coordinates: [-1.5, 52.5] },
  });
  expect(calls.addLayer).toHaveBeenCalledWith(expect.objectContaining({ id: PICKED_DOT }));
  layers.push(PICKED_DOT);
  ringDot(map, null);
  expect(calls.removeLayer).toHaveBeenCalledWith(PICKED_DOT);
  expect(calls.removeSource).toHaveBeenCalledWith(PICKED_DOT);
  expect(calls.addLayer).toHaveBeenCalledOnce();
});

it('leaves a dot near a pole to be ringed with its own kind', () => {
  const { map, calls } = fakeMap([DOT_LAYER]);
  ringDot(map, [-1.5, 88, 12]);
  expect(calls.addLayer).not.toHaveBeenCalled();
});

it('rings nothing while the dots are off', () => {
  const { map, calls } = fakeMap([]);
  ringDot(map, [-1.5, 52.5]);
  expect(calls.addLayer).not.toHaveBeenCalled();
});

it('sizes the HDR mode’s dots as the map’s: shared ones with their tile, and places by the steps between zooms', () => {
  expect(dotRadiusAt(5, 5)).toBe(1.25);
  expect(dotRadiusAt(6, 5)).toBe(2.5);
  expect(dotRadiusAt(11, 12)).toBeCloseTo(1.2);
  expect(dotRadiusAt(12, 12)).toBeCloseTo(1.8);
  expect(dotRadiusAt(13.5, 12)).toBeGreaterThan(1.8);
  expect(dotRadiusAt(13.5, 12)).toBeLessThan(4.5);
  expect(dotRadiusAt(19, 12)).toBe(7);
});
