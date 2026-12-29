/**
 * Dots on the share card's maps, which are flat and copied from the page's. An image stops at white and MapLibre draws
 * it, so a wide soft copy of the busiest dots under the others stands in for the page's glow.
 */
import type { LayerSpecification, Map as MlMap } from 'maplibre-gl';
import type { Theme } from '~/lib/basemaps';
import { byDot, dotColour, type DotSet } from './dotColours';
import { addDots, DOT_LAYER, DOT_SOURCE, DOT_TILE_LAYER, dotRadius, PICKED_DOT } from './dotLayer';
import { dotTileZoom } from './dotScale';
import { SPREAD_LAYER } from './style';

/** The source and layer of the square a picked place's records are rounded to, on the page's map. */
export const ROUNDED_SQUARE = 'dots-rounded-square';
const HALO_LAYER = 'dots-halo';
/** The halo's radius, as times the dot's. */
const HALO_SPREAD = 4;
/** How strong the halo is in each step of records: only the busiest have one. */
const HALO_OPACITIES = [0, 0, 0, 0.02, 0.06, 0.16, 0.35] as const;

/** The dots an image shows, in its own theme. */
export interface DotFrame {
  kind: 'dots';
  set: DotSet & { theme: Theme };
}

function haloLayer(set: DotSet): LayerSpecification {
  return {
    id: HALO_LAYER,
    type: 'circle',
    source: DOT_SOURCE,
    'source-layer': DOT_TILE_LAYER,
    paint: {
      'circle-color': dotColour(set),
      'circle-opacity': byDot(set.share, () => HALO_OPACITIES),
      'circle-radius': dotRadius(HALO_SPREAD),
      'circle-blur': 1,
      'circle-pitch-scale': 'viewport',
    },
  };
}

/** Takes off the dots, and the marks of a picked one, that came with the copy of the page's style. */
function clearCopied(map: MlMap): void {
  const sources: readonly string[] = [DOT_SOURCE, PICKED_DOT, ROUNDED_SQUARE];
  for (const layer of map.getStyle().layers) {
    if ('source' in layer && sources.includes(String(layer.source))) map.removeLayer(layer.id);
  }
  sources.filter((source) => map.getSource(source)).forEach((source) => map.removeSource(source));
}

/** Draws the dots on a share map, once its style is in. */
export function showShareDots(map: MlMap, { set }: DotFrame): void {
  if (!map.getLayer(SPREAD_LAYER)) {
    map.once('style.load', () => showShareDots(map, { kind: 'dots', set }));
    return;
  }
  clearCopied(map);
  addDots(map, set, () => dotTileZoom(map.getZoom()));
  if (set.theme === 'dark') map.addLayer(haloLayer(set), DOT_LAYER);
}
