// @vitest-environment jsdom
/** Areas in and out as files: GeoJSON both ways, the CSV of figures, and saving. */
import { AreaImportError, fromGeoJson, toGeoJson } from '~/lib/areas/geojson';
import { areasCsv } from '~/lib/areas/csv';
import type { AreaSummary } from '~/lib/areas/data';
import { cornersOf, type MapArea } from '~/lib/areas/model';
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
  name: 'Area A',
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

  it('names the unnamed, taking a bare geometry and a lone feature too', () => {
    expect(fromGeoJson(JSON.stringify(polygon(square(1))), [AREA]).areas[0]!.name).toBe('Area B');
    expect(fromGeoJson(JSON.stringify(feature(polygon(square(1)), { Name: 'Wood' })), []).areas[0]!.name).toBe('Wood');
    expect(fromGeoJson(JSON.stringify(feature(polygon(square(1)), null)), []).areas[0]!.name).toBe('Area A');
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

describe('areasCsv', () => {
  const summary: AreaSummary = {
    records: 1000,
    species: 40,
    threatened: 2,
    years: [],
    months: [],
    groups: [],
    datasets: [],
  };
  const size = { km2: 12.34567, perimeterKm: 15 };

  it('writes a row for each area, empty where a figure is missing', () => {
    const csv = areasCsv(
      [
        { name: 'Exe', size, summary },
        { name: 'Dart', size, summary: null },
      ],
      null,
    );
    expect(csv.split('\r\n')).toEqual([
      'Area,Size km2,Perimeter km,Records,Species,Threatened species,Records per km2',
      'Exe,12.346,15,1000,40,2,81',
      'Dart,12.346,15,,,,',
    ]);
  });

  it('adds the equal draw, quotes names and disarms formulas', () => {
    const areas = [
      { name: 'Wood, "north"', size, summary },
      { name: '=SUM(A1)', size, summary },
    ];
    const lines = areasCsv(areas, { draw: 500, species: [31.25] }).split('\r\n');
    expect(lines[0]).toMatch(/,Species in 500 records$/);
    expect(lines[1]).toBe('"Wood, ""north""",12.346,15,1000,40,2,81,31.25');
    expect(lines[2]).toMatch(/^'=SUM\(A1\),.*,$/);
  });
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
