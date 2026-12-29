/** The town nearest a dot, from the basemap's place names. */
import type { Map as MlMap } from 'maplibre-gl';
import { nearestTown } from '~/lib/map/nearestTown';

const town = (name: string, lng: number, lat: number, settlement = 'town') => ({
  properties: { name, class: settlement },
  geometry: { type: 'Point', coordinates: [lng, lat] },
});

function mapWith(towns: unknown[], layers: unknown[] = [{ source: 'basemap', 'source-layer': 'place' }]) {
  return { getStyle: () => ({ layers }), querySourceFeatures: () => towns } as unknown as MlMap;
}

describe('nearest town', () => {
  it('is the closest settlement, not a country or region', () => {
    const map = mapWith([
      town('Bristol', -2.6, 51.45),
      town('Bath', -2.36, 51.38),
      town('England', -2.4, 51.4, 'country'),
    ]);
    expect(nearestTown(map, [-2.4, 51.4])).toBe('Bath');
  });

  it('is none where all are far, or the basemap has no names', () => {
    expect(nearestTown(mapWith([town('Bristol', -2.6, 51.45)]), [10, 51])).toBeNull();
    expect(nearestTown(mapWith([town('Bristol', -2.6, 51.45)], []), [-2.6, 51.45])).toBeNull();
    expect(nearestTown({ getStyle: () => undefined } as unknown as MlMap, [0, 0])).toBeNull();
  });
});
