/** The game's globe: the plain basemap with a pin, and the animal's range once it is given away. */
import type { Map as MlMap, StyleSpecification } from 'maplibre-gl';
import { readMapColors } from '~/lib/map/mapColors';
import type { Hex, LngLat } from '~/lib/map/occGrid';
import { buildStyle, drawOverlay, EMPTY, SPREAD_LAYER } from '~/lib/map/style';
import { rampColors } from '~/lib/ramp';
import { currentTheme } from '~/lib/theme';

/** The ramp's stop for the range, which stands out from the land in both themes. */
const RANGE_STOP = 4;

/** The pin as the map's `near` source draws it. */
function pinData(pin: LngLat | null): GeoJSON.FeatureCollection {
  if (!pin) return EMPTY;
  return {
    type: 'FeatureCollection',
    features: [{ type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: pin } }],
  };
}

/** The basemap in the page's theme. */
export function globeStyle(): Promise<StyleSpecification> {
  return buildStyle('plain', currentTheme(), readMapColors(), { hexes: null, selected: EMPTY, near: EMPTY });
}

/** Draws the pin and the range; either can be missing. */
export function drawAnswer(map: MlMap, pin: LngLat | null, range: readonly Hex[]): void {
  drawOverlay(map, 'near', pinData(pin));
  drawOverlay(map, 'spread', { type: 'FeatureCollection', features: [...range] });
  // One colour, not density: the question is where it lives, not where people look.
  if (map.getLayer(SPREAD_LAYER)) map.setPaintProperty(SPREAD_LAYER, 'fill-color', rampColors()[RANGE_STOP]!);
}
