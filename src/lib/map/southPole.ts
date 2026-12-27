/**
 * The ground at the South Pole on the vector basemap. Map tiles end at about 85° south, and MapLibre's globe stretches
 * whatever touches their edge on to the pole. One sliver of sea does, which showed as a dark wedge in the ice.
 */
import type { FillLayerSpecification, LayerSpecification, StyleSpecification } from 'maplibre-gl';

const SOURCE = 'south-pole';
/** The basemap's ice, which covers the rest of the ground there. */
const ICE_LAYER = 'landcover_glacier';

/** Just short of the tiles' edge, so the ground touches it and is stretched to the pole too. */
const NORTH_EDGE = -85;
const GROUND: GeoJSON.Polygon = {
  type: 'Polygon',
  coordinates: [
    [
      [-180, -90],
      [180, -90],
      [180, NORTH_EDGE],
      [-180, NORTH_EDGE],
      [-180, -90],
    ],
  ],
};

/**
 * The sources and layers that cover the sea at the pole with land, then with ice as the basemap draws it, so that no
 * edge shows. None for a basemap without ice of its own, such as satellite pictures.
 * @param layers The basemap's layers, in the theme's colours.
 */
export function southPoleGround(
  layers: readonly LayerSpecification[],
  land: string,
): Pick<StyleSpecification, 'sources' | 'layers'> {
  const ice = layers.find((layer): layer is FillLayerSpecification => layer.id === ICE_LAYER && layer.type === 'fill');
  if (!ice) return { sources: {}, layers: [] };
  return {
    sources: { [SOURCE]: { type: 'geojson', data: GROUND } },
    layers: [
      { id: 'south-pole-land', type: 'fill', source: SOURCE, paint: { 'fill-color': land } },
      { id: 'south-pole-ice', type: 'fill', source: SOURCE, paint: { ...ice.paint } },
    ],
  };
}
