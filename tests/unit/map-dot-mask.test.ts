/** The mask that fades the dots outside GIS mode's selection. */
import type { Map as MlMap } from 'maplibre-gl';
import type { LngLat } from '~/lib/gbif/params';
import { DOT_MASK, maskDots } from '~/lib/map/dotMask';

const square = (west: number): LngLat[] => [
  [west, 50],
  [west + 2, 50],
  [west + 2, 52],
  [west, 52],
];

/** A map that keeps its layers in order. */
function fakeMap(layers: string[]) {
  const map = {
    getLayer: (id: string) => layers.find((layer) => layer === id),
    getLayersOrder: () => [...layers],
    addSource: vi.fn(),
    removeSource: vi.fn(),
    removeLayer: (id: string) => void layers.splice(layers.indexOf(id), 1),
    addLayer: ({ id }: { id: string }, above?: string) => void layers.splice(layers.indexOf(above!), 0, id),
  };
  return { map: map as unknown as MlMap, layers, addSource: map.addSource };
}

const ringsGiven = ({ addSource }: ReturnType<typeof fakeMap>) =>
  (addSource.mock.lastCall![1] as { data: GeoJSON.Polygon }).data.coordinates;

it('goes over the dots and their light, under the names, with the selection cut out', () => {
  const fake = fakeMap(['dots', 'dots-polar', 'dots-hdr', 'names']);
  maskDots(fake.map, [square(0), square(2)], '#000');
  expect(fake.layers).toEqual(['dots', 'dots-polar', 'dots-hdr', DOT_MASK, 'names']);
  expect(ringsGiven(fake)).toHaveLength(3);
  maskDots(fake.map, null, '#000');
  expect(fake.layers).not.toContain(DOT_MASK);
});

it('cuts an outline over the 180° line in two', () => {
  const fake = fakeMap(['dots', 'names']);
  maskDots(fake.map, [square(179)], '#000');
  const lngs = ringsGiven(fake).flatMap((ring) => ring.map(([lng]) => lng!));
  expect(ringsGiven(fake)).toHaveLength(3);
  expect(Math.max(...lngs)).toBe(180);
  expect(Math.min(...lngs)).toBe(-180);
});

it('waits for the dots', () => {
  const fake = fakeMap(['names']);
  maskDots(fake.map, [square(0)], '#000');
  expect(fake.addSource).not.toHaveBeenCalled();
});
