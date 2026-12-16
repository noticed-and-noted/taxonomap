/** The zoom from which an expanded record's area shows on the map; its dot shows at every zoom. */
import type { Map as MlMap } from 'maplibre-gl';
import type { RecordArea } from './recordPlace';
import { RECORD_AREA_LAYERS, RECORD_DOT_DIAMETER_PX, RECORD_MIN_ZOOM } from './style';

/** The mercator world's width in px at zoom 0. */
const WORLD_PX = 512;
const DEGREES_AROUND = 360;

/**
 * The zoom from which an area spans RECORD_DOT_DIAMETER_PX on screen, as wide as the record's dot, before which the dot covers it.
 * @returns Infinity without an area.
 */
export function zoomShowingArea(area: RecordArea | null | undefined): number {
  if (!area) return Infinity;
  const positions = (area.type === 'Polygon' ? [area.coordinates] : area.coordinates).flat(2) as unknown as number[][];
  const lngs = positions.map(([lng]) => lng!);
  const lats = positions.map(([, lat]) => lat!);
  const span = Math.max(Math.max(...lngs) - Math.min(...lngs), Math.max(...lats) - Math.min(...lats));
  return span > 0 ? Math.log2((DEGREES_AROUND * RECORD_DOT_DIAMETER_PX) / (WORLD_PX * span)) : Infinity;
}

/**
 * Show the record's area from `areaMinZoom` (RECORD_MIN_ZOOM while there is none), or from `finerMinZoom` if
 * sooner, where the grid turns finer than the selected cell: mid-gesture, before the new cells load.
 */
export function sizeRecordLayers(map: MlMap, finerMinZoom: number, areaMinZoom = Infinity): void {
  const maxZoom = map.getMaxZoom() + 1;
  const areaZoom = Number.isFinite(areaMinZoom) ? areaMinZoom : RECORD_MIN_ZOOM;
  for (const layer of RECORD_AREA_LAYERS) {
    if (map.getLayer(layer)) map.setLayerZoomRange(layer, Math.min(finerMinZoom, areaZoom), maxZoom);
  }
}
