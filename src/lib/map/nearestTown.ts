/** The town nearest a place, read from the basemap's own place names, so nothing more is asked of anyone. */
import type { Map as MlMap, MapGeoJSONFeature } from 'maplibre-gl';

/** The basemap tiles' layer of settlements, as OpenMapTiles names it. */
const PLACE_LAYER = 'place';
const SETTLEMENTS = new Set(['city', 'town', 'village', 'suburb', 'hamlet', 'island']);
/** Past this a town says little of where a place is. */
const MOST_AWAY_KM = 30;
const KM_PER_DEGREE = 111.32;

type Point = readonly [lng: number, lat: number, ...unknown[]];

function kmApart([lng, lat]: Point, [otherLng, otherLat]: Point): number {
  const across = (lng - otherLng) * Math.cos((lat * Math.PI) / 180);
  return Math.hypot(across, lat - otherLat) * KM_PER_DEGREE;
}

const nameOf = ({ properties }: Pick<MapGeoJSONFeature, 'properties'>): string | undefined =>
  properties['name:en'] ?? properties['name_en'] ?? properties['name'];

/** The nearest named settlement to a place among the tiles the map has loaded; null when none is near. */
export function nearestTown(map: MlMap, place: Point): string | null {
  const layers = map.getStyle()?.layers ?? [];
  const names = layers.find((layer) => 'source-layer' in layer && layer['source-layer'] === PLACE_LAYER);
  if (!names || !('source' in names) || typeof names.source !== 'string') return null;
  let nearest: { name: string; away: number } | null = null;
  for (const town of map.querySourceFeatures(names.source, { sourceLayer: PLACE_LAYER })) {
    const name = nameOf(town);
    if (!name || town.geometry.type !== 'Point' || !SETTLEMENTS.has(town.properties['class'])) continue;
    const away = kmApart(place, town.geometry.coordinates as [number, number]);
    if (away < (nearest?.away ?? MOST_AWAY_KM)) nearest = { name, away };
  }
  return nearest?.name ?? null;
}
