// @vitest-environment jsdom
/** What is drawn, in and out as files: GeoJSON both ways, rows as CSV, and saving. */
import { AreaImportError, fromGeoJson, toGeoJson } from '~/lib/areas/geojson';
import { csvText } from '~/lib/areas/csv';
import { cornersOf, type MapArea, type MapItem } from '~/lib/areas/model';
import { simplify } from '~/lib/areas/simplify';
import type { LngLat } from '~/lib/gbif/params';
import { saveFile } from '~/lib/util/saveFile';

const square = (size: number, lng = 0): number[][] => [
  [lng, 0],
  [lng + size, 0],
  [lng + size, size],
  [lng, size],
  [lng, 0],
];
const feature = (geometry: unknown, properties: unknown = {}) => ({ type: 'Feature', properties, geometry });
const polygon = (...rings: unknown[]) => ({ type: 'Polygon', coordinates: rings });
const collection = (...features: unknown[]) => JSON.stringify({ type: 'FeatureCollection', features });
const AREA: MapArea = {
  name: 'Area 1',
  shape: {
    kind: 'polygon',
    corners: [
      [0, 0],
      [1, 0],
      [1, 1],
    ],
  },
};

describe('fromGeoJson', () => {
  it('reads back what is saved, a circle as its outline', () => {
    const circle: MapArea = { name: 'Round', shape: { kind: 'circle', centre: [5, 5], radiusKm: 10 } };
    const { areas, notes } = fromGeoJson(JSON.stringify(toGeoJson([AREA, circle])), []);
    expect(areas[0]).toEqual(AREA);
    expect(areas[1]).toMatchObject({ name: 'Round', shape: { kind: 'polygon' } });
    expect(notes).toEqual([]);
  });

  it('saves a line as one, which isn’t read back as an area', () => {
    const path: [number, number][] = [
      [0, 0],
      [1, 1],
    ];
    const walk: MapItem = { name: 'Walk', shape: { kind: 'line', corners: path } };
    const saved = toGeoJson([walk, AREA]);
    expect(saved.features[0]!.geometry).toEqual({ type: 'LineString', coordinates: path });
    const { areas, notes } = fromGeoJson(JSON.stringify(saved), []);
    expect(areas).toEqual([AREA]);
    expect(notes).toEqual(['1 of the file’s shapes could not be used.']);
  });

  it('names the unnamed, taking a bare geometry and a lone feature too', () => {
    expect(fromGeoJson(JSON.stringify(polygon(square(1))), [AREA]).areas[0]!.name).toBe('Area 2');
    expect(fromGeoJson(JSON.stringify(feature(polygon(square(1)), { Name: 'Wood' })), []).areas[0]!.name).toBe('Wood');
    expect(fromGeoJson(JSON.stringify(feature(polygon(square(1)), null)), []).areas[0]!.name).toBe('Area 1');
  });

  it('keeps the largest part of several and fills holes, saying so', () => {
    const parts = { type: 'MultiPolygon', coordinates: [[square(1)], [square(3, 10), square(1, 11)]] };
    const { areas, notes } = fromGeoJson(collection(feature(parts)), []);
    expect(areas[0]!.shape).toMatchObject({
      corners: [
        [10, 0],
        [13, 0],
        [13, 3],
        [10, 3],
      ],
    });
    expect(notes).toEqual(['Only the largest part of each area was kept, with any holes filled in.']);
  });

  it('simplifies a detailed outline, saying so', () => {
    const detailed = Array.from({ length: 300 }, (_unused, index) => {
      const angle = (index / 300) * 2 * Math.PI;
      return [Math.cos(angle), Math.sin(angle)];
    });
    const { areas, notes } = fromGeoJson(collection(feature(polygon(detailed))), []);
    expect(cornersOf(areas[0]!.shape)).toHaveLength(60);
    expect(notes).toEqual(['Outlines were simplified to 60 corners.']);
  });

  it('counts what it can’t use and what doesn’t fit', () => {
    const point = feature({ type: 'Point', coordinates: [0, 0] });
    const metres = feature(polygon(square(300_000)));
    const words = feature(polygon([['a', 'b']]));
    const flat = feature(polygon('nonsense'));
    const holeless = feature(polygon([null, [0, 0]]));
    const speck = feature(polygon(square(0.0002)));
    const good = feature(polygon(square(1)));
    const file = collection(point, metres, words, flat, holeless, speck, null, good, good);
    const { areas, notes } = fromGeoJson(file, [AREA, AREA, AREA, AREA]);
    expect(areas).toHaveLength(1);
    expect(notes).toEqual([
      '6 of the file’s shapes could not be used.',
      '1 more did not fit: there can be 5 areas at once.',
    ]);
  });

  it.each(['not json', '4', collection(), collection(feature(null))])('refuses a file with no areas: %s', (text) => {
    expect(() => fromGeoJson(text, [])).toThrow(AreaImportError);
  });
});

it('drops the corners that matter least, thinning a huge outline first', () => {
  const corners: LngLat[] = [
    [0, 0],
    [1, 0.001],
    [2, 0],
    [2, 2],
    [0, 2],
  ];
  expect(simplify(corners, 4)).toEqual([
    [0, 0],
    [2, 0],
    [2, 2],
    [0, 2],
  ]);
  const huge = Array.from({ length: 2500 }, (_unused, index): LngLat => [index, index % 7]);
  expect(simplify(huge, 1000)).toHaveLength(834);
});

it('writes rows as CSV, rounding figures, quoting names and disarming formulas', () => {
  const rows = [
    ['Name', 'Size km2'],
    ['Wood, "north"', 12.34567],
    ['=SUM(A1)', 3],
  ];
  expect(csvText(rows).split('\r\n')).toEqual(['Name,Size km2', '"Wood, ""north""",12.346', "'=SUM(A1),3"]);
});

it('saves text through a link, letting go of it afterwards', () => {
  vi.useFakeTimers();
  const create = vi.fn(() => 'blob:areas');
  const revoke = vi.fn();
  vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: create, revokeObjectURL: revoke }));
  const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
  saveFile('areas.csv', 'a,b', 'text/csv');
  expect(click).toHaveBeenCalledOnce();
  expect((click.mock.contexts[0] as HTMLAnchorElement).download).toBe('areas.csv');
  vi.runAllTimers();
  expect(revoke).toHaveBeenCalledWith('blob:areas');
  vi.useRealTimers();
});
