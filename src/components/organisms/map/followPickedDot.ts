/** Keeps what goes with the picked dot: where it is on the screen, the town near it, and its records' grid square. */
import type { Map as MlMap } from 'maplibre-gl';
import { nearestTown } from '~/lib/map/nearestTown';
import { ROUNDED_SQUARE } from '~/lib/map/shareDots';
import { $dotsDrawMap, $pickedDotAt, $pickedDotTown, $roundedSquare } from '~/stores/dots';
import { $selectedHex, type HexPoint } from '~/stores/explorer';

const SQUARE_WIDTH_PX = 2;
const SQUARE_DASH = [2, 2];
/** How far off, in degrees, a point behind the globe lands when read back from the screen. */
const BEHIND_DEGREES = 1;

/** Where a place is on the map; null when the globe hides it. */
function screenPoint(map: MlMap, [lng, lat]: NonNullable<HexPoint>): { x: number; y: number } | null {
  const { x, y } = map.project([lng, lat]);
  const front = map.unproject([x, y]);
  const across = Math.abs(((front.lng - lng + 540) % 360) - 180) * Math.cos((lat * Math.PI) / 180);
  return Math.hypot(across, front.lat - lat) < BEHIND_DEGREES ? { x, y } : null;
}

/** Draws the outline of the square, or takes it off. */
function drawSquare(map: MlMap): void {
  if (map.getLayer(ROUNDED_SQUARE)) {
    map.removeLayer(ROUNDED_SQUARE);
    map.removeSource(ROUNDED_SQUARE);
  }
  const ring = $roundedSquare.get();
  if (!ring || !map.isStyleLoaded()) return;
  map.addSource(ROUNDED_SQUARE, { type: 'geojson', data: { type: 'LineString', coordinates: ring } });
  const accent = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim();
  map.addLayer({
    id: ROUNDED_SQUARE,
    type: 'line',
    source: ROUNDED_SQUARE,
    paint: { 'line-color': accent, 'line-width': SQUARE_WIDTH_PX, 'line-dasharray': SQUARE_DASH },
  });
}

/** Follows the picked dot and the map until stopped. */
export function followPickedDot(map: MlMap): () => void {
  const place = () => {
    const picked = $dotsDrawMap.get() ? $selectedHex.get() : null;
    $pickedDotAt.set(picked && screenPoint(map, picked));
  };
  const findTown = () => {
    const picked = $dotsDrawMap.get() ? $selectedHex.get() : null;
    $pickedDotTown.set(picked && nearestTown(map, picked));
  };
  // The names around a picked dot may still be loading.
  const findMissingTown = () => {
    if ($selectedHex.get() && $pickedDotTown.get() === null) findTown();
  };
  const redrawSquare = () => drawSquare(map);
  map.on('move', place);
  map.on('resize', place);
  map.on('idle', findMissingTown);
  map.on('style.load', redrawSquare);
  const stops = [
    $selectedHex.subscribe(() => {
      place();
      findTown();
    }),
    $roundedSquare.listen(redrawSquare),
    () => map.off('move', place),
    () => map.off('resize', place),
    () => map.off('idle', findMissingTown),
    () => map.off('style.load', redrawSquare),
  ];
  return () => stops.forEach((stop) => stop());
}
