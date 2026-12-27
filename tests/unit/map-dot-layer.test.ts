/** The dots' source and layer on a map, and finding the dot under the pointer. */
import type { Map as MlMap } from 'maplibre-gl';
import { addDots, dotAt, DOT_LABELS, DOT_LAYER, DOT_SOURCE, paintDots, removeDots } from '~/lib/map/dotLayer';
import { SPREAD_LAYER } from '~/lib/map/style';

/** A map with these layers, which only keeps what it is given. */
function fakeMap(layers: string[]) {
  const map = {
    getLayer: (id: string) => (layers.includes(id) ? { id } : undefined),
    getLayersOrder: () => layers,
    addSource: vi.fn(),
    addLayer: vi.fn(),
    setSourceTileLodParams: vi.fn(),
    removeLayer: vi.fn(),
    removeSource: vi.fn(),
    setPaintProperty: vi.fn(),
    queryRenderedFeatures: vi.fn((): object[] => []),
  };
  return { map: map as unknown as MlMap, calls: map };
}

it('draws the dots over the other data and under the names', () => {
  const { map, calls } = fakeMap(['land', SPREAD_LAYER, 'names']);
  addDots(map);
  expect(calls.addSource).toHaveBeenCalledWith(DOT_SOURCE, expect.objectContaining({ maxzoom: 12 }));
  expect(calls.setSourceTileLodParams).toHaveBeenCalledWith(1, 1, DOT_SOURCE);
  expect(calls.addLayer).toHaveBeenCalledWith(expect.objectContaining({ id: DOT_LAYER, type: 'circle' }), 'names');
});

it('waits for the style, and draws them once', () => {
  for (const layers of [[], [SPREAD_LAYER, DOT_LAYER]]) {
    const { map, calls } = fakeMap(layers);
    addDots(map);
    expect(calls.addLayer).not.toHaveBeenCalled();
  }
});

it('colours by records in the ramp’s seven steps, as the legend says', () => {
  const { map, calls } = fakeMap([DOT_LAYER]);
  paintDots(map);
  const colour = calls.setPaintProperty.mock.calls[0]![2] as unknown[];
  expect(colour.filter((part) => typeof part === 'number')).toEqual([2, 10, 100, 1000, 10_000, 100_000]);
  expect(DOT_LABELS).toEqual(['1', '2', '10', '100', '1K', '10K', '100K']);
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
  paintDots(map);
  expect(dotAt(map, { x: 5, y: 5 }, 'fine')).toBeNull();
  expect(calls.removeLayer).not.toHaveBeenCalled();
  expect(calls.setPaintProperty).not.toHaveBeenCalled();
});

it('finds the busiest dot in reach, further for a finger', () => {
  const { map, calls } = fakeMap([DOT_LAYER]);
  expect(dotAt(map, { x: 20, y: 20 }, 'fine')).toBeNull();
  calls.queryRenderedFeatures.mockReturnValue([
    { properties: { total: 1, zoom: 12 } },
    { properties: { total: 40, zoom: 12 } },
  ]);
  expect(dotAt(map, { x: 20, y: 20 }, 'coarse')).toEqual({ records: 40, isPlace: true });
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
  calls.queryRenderedFeatures.mockReturnValue([{ properties: { total: 7, zoom: 9 } }]);
  expect(dotAt(map, { x: 20, y: 20 }, 'fine')).toEqual({ records: 7, isPlace: false });
});
