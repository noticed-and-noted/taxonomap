/** The zooms an expanded record's area shows from. */
import type { Map as MlMap } from 'maplibre-gl';
import { sizeRecordLayers, zoomShowingArea } from '~/lib/map/recordZoom';
import { RECORD_DOT_DIAMETER_PX, RECORD_DOT_LAYER, RECORD_MIN_ZOOM } from '~/lib/map/style';

const MAX_ZOOM = 22;

/** A stand-in map that records each layer's zoom range. */
function fakeMap(hasLayers = true) {
  const ranges = new Map<string, [number, number]>();
  const map = {
    ranges,
    getLayer: (id: string) => (hasLayers ? { id } : undefined),
    getMaxZoom: () => MAX_ZOOM,
    setLayerZoomRange: (id: string, min: number, max: number) => ranges.set(id, [min, max]),
  };
  return map;
}

const asMap = (map: ReturnType<typeof fakeMap>) => map as unknown as MlMap;

describe('sizeRecordLayers', () => {
  it('does nothing before the style has the record layers', () => {
    const map = fakeMap(false);
    sizeRecordLayers(asMap(map), Infinity);
    expect(map.ranges.size).toBe(0);
  });

  it('shows the area from the record zoom, leaving the dot at every zoom', () => {
    const map = fakeMap();
    sizeRecordLayers(asMap(map), Infinity);
    expect(map.ranges.get('record-area')).toEqual([RECORD_MIN_ZOOM, MAX_ZOOM + 1]);
    expect(map.ranges.get('record-edge')).toEqual([RECORD_MIN_ZOOM, MAX_ZOOM + 1]);
    expect(map.ranges.has(RECORD_DOT_LAYER)).toBe(false);
  });

  it('shows the area sooner where the grid turns finer', () => {
    const map = fakeMap();
    sizeRecordLayers(asMap(map), 3);
    expect(map.ranges.get('record-area')).toEqual([3, MAX_ZOOM + 1]);
  });
});

describe('area zoom', () => {
  it('shows a wide area from where it is as wide as the dot', () => {
    const map = fakeMap();
    sizeRecordLayers(asMap(map), Infinity, 5);
    expect(map.ranges.get('record-area')).toEqual([5, MAX_ZOOM + 1]);
  });

  it('finds the zoom where an area spans the dot', () => {
    const area: GeoJSON.Polygon = {
      type: 'Polygon',
      coordinates: [
        [
          [0, 0],
          [1, 0],
          [1, 1],
          [0, 1],
          [0, 0],
        ],
      ],
    };
    const zoom = zoomShowingArea(area);
    const widthPx = (512 * 2 ** zoom) / 360;
    expect(widthPx).toBeCloseTo(RECORD_DOT_DIAMETER_PX, 5);
  });

  it('reads a multi-polygon, and has no zoom for a single point', () => {
    const multi: GeoJSON.MultiPolygon = {
      type: 'MultiPolygon',
      coordinates: [
        [
          [
            [0, 0],
            [1, 0],
            [1, 1],
            [0, 0],
          ],
        ],
      ],
    };
    const point: GeoJSON.Polygon = { type: 'Polygon', coordinates: [[[5, 5]]] };
    expect(zoomShowingArea(multi)).toBeLessThan(Infinity);
    expect(zoomShowingArea(point)).toBe(Infinity);
  });

  it('has no zoom without an area', () => {
    expect(zoomShowingArea(null)).toBe(Infinity);
  });
});
