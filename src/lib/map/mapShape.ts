/** Drawing the map as a globe or flat: MapLibre's settings for each, and the map button that switches between them. */
import type { IControl, Map as MlMap } from 'maplibre-gl';
import type { MapShape } from '~/stores/map-shape';

const PROJECTIONS = { globe: 'globe', flat: 'mercator' } as const satisfies Record<MapShape, string>;

/** The style's projection for a shape. */
export const projectionOf = (shape: MapShape) => ({ type: PROJECTIONS[shape] });

/**
 * Draws the map in a shape, keeping its centre and zoom as near as that shape allows. The flat map repeats sideways,
 * so it can be dragged across the antimeridian.
 */
export function applyMapShape(map: MlMap, shape: MapShape): void {
  map.setRenderWorldCopies(shape === 'flat');
  if (map.getProjection()?.type === PROJECTIONS[shape]) return;
  map.stop();
  map.setProjection(projectionOf(shape));
  // MapLibre moves the camera within the new shape's limits without a word: a jump to where it is tells everything
  // that follows the map's moves.
  map.jumpTo({ center: map.getCenter(), zoom: map.getZoom() });
}

/** What the button does, by the shape the map is in. */
const SWITCH_LABELS: Record<MapShape, string> = { globe: 'Switch to flat map', flat: 'Switch to globe' };

/** The map button that switches between globe and flat, its icon (the shape it switches to) drawn by MapCanvas's styles. */
export interface ShapeControl extends IControl {
  /** Brings the button up to date with the shape the map is in. */
  show: (shape: MapShape) => void;
}

/**
 * The globe and flat map switch as a MapLibre control, so it sits in the locate, zoom and info stack.
 * @param onSwitch Told the shape a press asks for.
 */
export function createShapeControl(initial: MapShape, onSwitch: (shape: MapShape) => void): ShapeControl {
  let shown = initial;
  const container = document.createElement('div');
  container.className = 'maplibregl-ctrl maplibregl-ctrl-group';
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'maplibregl-ctrl-shape';
  const icon = document.createElement('span');
  icon.className = 'maplibregl-ctrl-icon';
  icon.setAttribute('aria-hidden', 'true');
  button.append(icon);
  container.append(button);

  /** Names the button after the shape it switches to. */
  function show(shape: MapShape) {
    shown = shape;
    button.dataset['shape'] = shape;
    button.title = SWITCH_LABELS[shape];
    button.setAttribute('aria-label', SWITCH_LABELS[shape]);
  }

  show(initial);
  button.addEventListener('click', () => onSwitch(shown === 'globe' ? 'flat' : 'globe'));
  return { show, onAdd: () => container, onRemove: () => container.remove() };
}
