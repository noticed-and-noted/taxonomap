/** The towns the basemap has loaded names for, so GIS mode can say where a hexagon is without asking another service. */
import type { Map as MlMap } from 'maplibre-gl';
import type { TownName } from '~/lib/gis/naming';

/** The layer of the basemap's vector tiles that names places. */
const PLACE_LAYER = 'place';
/** Larger than a village, so the names are ones people know. */
const TOWN_CLASSES = ['city', 'town'];

/** The basemap's towns in the tiles loaded now, each once; none on a basemap without vector tiles. */
export function townsOn(map: MlMap): TownName[] {
  const source = map
    .getStyle()
    .layers.flatMap((layer) =>
      'source-layer' in layer && layer['source-layer'] === PLACE_LAYER ? [layer.source] : [],
    )[0];
  if (!source) return [];
  const towns = new Map<string, TownName>();
  for (const { geometry, properties } of map.querySourceFeatures(source, { sourceLayer: PLACE_LAYER })) {
    const name = (properties['name:en'] ?? properties['name']) as string | undefined;
    if (!name || geometry.type !== 'Point' || !TOWN_CLASSES.includes(String(properties['class']))) continue;
    const [lng = 0, lat = 0] = geometry.coordinates;
    towns.set(name, { name, place: [lng, lat] });
  }
  return [...towns.values()];
}

/** Shows or hides the basemap's names. */
export function showNames(map: MlMap, isShown: boolean): void {
  for (const layer of map.getStyle().layers) {
    if (layer.type === 'symbol') map.setLayoutProperty(layer.id, 'visibility', isShown ? 'visible' : 'none');
  }
}
