/** Moving the map to the device's location, zooming in to a town unless the map is already closer. */
import { flyToLocation } from '~/stores/fly-to-location';
import { $mapView } from '~/stores/explorer';
import { $flyTo } from '~/stores/map-messages';

describe('flyToLocation', () => {
  it('zooms in to a town from a far-out map', () => {
    $mapView.set({ ...$mapView.get(), zoom: 2 });

    flyToLocation(2.35, 48.85);

    expect($flyTo.get()).toEqual({ kind: 'point', lng: 2.35, lat: 48.85, zoom: 10 });
  });

  it('keeps the zoom when the map is already closer', () => {
    $mapView.set({ ...$mapView.get(), zoom: 14 });

    flyToLocation(2.35, 48.85);

    expect($flyTo.get()).toMatchObject({ zoom: 14 });
  });
});
