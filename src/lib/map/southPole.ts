/**
 * Ice over the South Pole. Map tiles end at 85° south and MapLibre stretches whatever touches their edge on to the
 * pole. By the Ross Ice Shelf that is a sliver of sea, which would become a dark wedge across the ice.
 */
import type { FillLayerSpecification, LayerSpecification, StyleSpecification } from 'maplibre-gl';

const SOURCE = 'south-pole';
const WATER_LAYER = 'water';
const ICE_LAYER = /glacier/;
/** Where the cover starts: just inside the tiles, whose edge MapLibre stretches it from. */
const COVER_FROM_LAT = -85;
const PAST_TILES_LAT = -86;

/** A strip along the tiles' southern edge, right round the world. */
const EDGE_STRIP: GeoJSON.Polygon = {
  type: 'Polygon',
  coordinates: [
    [
      [-180, PAST_TILES_LAT],
      [180, PAST_TILES_LAT],
      [180, COVER_FROM_LAT],
      [-180, COVER_FROM_LAT],
      [-180, PAST_TILES_LAT],
    ],
  ],
};

/** The basemap's own ice layer over the strip, so the cover matches the ice around it at every zoom. */
function iceOverStrip(ice: FillLayerSpecification): FillLayerSpecification {
  const { filter: _filter, 'source-layer': _sourceLayer, ...look } = ice;
  return { ...look, id: `${SOURCE}-ice`, source: SOURCE };
}

/**
 * Covers the sea stretched to the South Pole with land and ice. A style with no water is returned as it is.
 * @param style A vector basemap, already in the theme's colours.
 * @param land The land's colour, under the ice.
 */
export function coverSouthPole(style: StyleSpecification, land: string): StyleSpecification {
  const isWater = ({ id }: LayerSpecification) => id === WATER_LAYER;
  const isIce = (layer: LayerSpecification): layer is FillLayerSpecification =>
    layer.type === 'fill' && ICE_LAYER.test(layer.id);
  if (!style.layers.some(isWater)) return style;

  const ice = style.layers.find(isIce);
  const above = style.layers.findLastIndex((layer) => isWater(layer) || isIce(layer)) + 1;
  const cover: LayerSpecification[] = [
    { id: SOURCE, type: 'fill', source: SOURCE, paint: { 'fill-color': land, 'fill-antialias': false } },
    ...(ice ? [iceOverStrip(ice)] : []),
  ];
  return {
    ...style,
    // One tile for every zoom: MapLibre clips each of a source's tiles in every frame.
    sources: { ...style.sources, [SOURCE]: { type: 'geojson', data: EDGE_STRIP, maxzoom: 0 } },
    layers: [...style.layers.slice(0, above), ...cover, ...style.layers.slice(above)],
  };
}
