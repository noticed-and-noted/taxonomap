/** Draws the dots trial on the page's map while it is on, as its stores ask. */
import type { Map as MlMap } from 'maplibre-gl';
import {
  addDots,
  DOT_SOURCE,
  dotAt,
  paintDots,
  removeDots,
  ringDot,
  sizeDotTiles,
  type MapDot,
} from '~/lib/map/dotLayer';
import { dotTileZoom, globeDotZoom } from '~/lib/map/dotScale';
import { loadDotSet, type DotTotals } from '~/lib/map/dotTiles';
import { $dotsAttempt, $dotsDrawMap, $dotSet, $dotsState, $dotTileZoom, $missingDotSets } from '~/stores/dots';
import { $selectedHex, clearHexSelection } from '~/stores/explorer';
import { isMapFlat } from '~/stores/map-shape';
import { $ramp } from '~/stores/ramp';

/** The dots on the page's map. */
export interface DotsDrawing {
  /** The dot at a point on the screen; none while the dots are off. */
  dotAt: (point: { x: number; y: number }) => MapDot | null;
  stop: () => void;
}

const setStatus = (status: 'loading' | 'ready' | 'failed') => $dotsState.set({ ...$dotsState.get(), status });

const pointer = () => (window.matchMedia('(pointer: coarse)').matches ? 'coarse' : 'fine');

/** Keeps the dots' status as their tiles load, until stopped. */
function followLoading(map: MlMap): () => void {
  const onLoading = ({ sourceId }: { sourceId?: string }) => {
    if (sourceId === DOT_SOURCE) setStatus('loading');
  };
  const onIdle = () => {
    if (map.getSource(DOT_SOURCE)) setStatus('ready');
  };
  map.on('sourcedataloading', onLoading);
  map.on('idle', onIdle);
  return () => {
    map.off('sourcedataloading', onLoading);
    map.off('idle', onIdle);
  };
}

/** The map's zoom for choosing dot tiles: its own when flat, and evened out by latitude on a globe. */
function dotZoom(map: MlMap): number {
  const zoom = map.getZoom();
  if (isMapFlat()) return zoom;
  const { clientWidth: width, clientHeight: height } = map.getContainer();
  return globeDotZoom({ lat: map.getCenter().lat, zoom, width, height });
}

/** Keeps the zoom of the tiles the dots are drawn from, for the map and the legend, until stopped. */
function followZoom(map: MlMap): () => void {
  $dotTileZoom.set(dotTileZoom(dotZoom(map)));
  // Not only on `zoom`: panning a globe changes its zoom too. A flat map picks its tiles by its zoom alone.
  const onMove = () => {
    $dotTileZoom.set(dotTileZoom(dotZoom(map), isMapFlat() ? undefined : $dotTileZoom.get()));
    sizeDotTiles(map, $dotTileZoom.get());
  };
  map.on('move', onMove);
  return () => map.off('move', onMove);
}

/** Puts the dots on the map once the list of files of the set asked for is in. */
function draw(map: MlMap): void {
  const { name, totals } = $dotsState.get();
  if (!totals || name !== $dotSet.get()) return;
  addDots(map, { name, share: totals.share }, () => $dotTileZoom.get());
  ringDot(map, $selectedHex.get());
}

/** Swaps in a set's dots, or gives the map back to the hexagons if the bake has none. */
function show(map: MlMap, name: string, totals: DotTotals | null): void {
  if (!totals) {
    $missingDotSets.set([...$missingDotSets.get(), name]);
    return;
  }
  removeDots(map);
  $dotsState.set({ status: 'loading', name, totals });
  draw(map);
}

/** Loads the set of dots asked for and shows it, or takes the dots off for none. */
async function follow(map: MlMap, name: string | null): Promise<void> {
  if (name === null) {
    removeDots(map);
    return;
  }
  setStatus('loading');
  // Another may be asked for meanwhile.
  const isWanted = () => $dotSet.get() === name;
  try {
    const totals = await loadDotSet(name);
    if (isWanted()) show(map, name, totals);
  } catch {
    // The legend says so, and offers to try again.
    if (isWanted()) setStatus('failed');
  }
}

/** Follows the stores until stopped. */
export function drawDots(map: MlMap): DotsDrawing {
  const redraw = () => draw(map);
  map.on('style.load', redraw);
  const stops = [
    followLoading(map),
    followZoom(map),
    $dotSet.subscribe((name) => void follow(map, name)),
    // The cell picked goes with its layer: a dot isn't a hexagon.
    $dotsDrawMap.listen(clearHexSelection),
    $dotsAttempt.listen(() => void follow(map, $dotSet.get())),
    $ramp.listen(() => paintDots(map, $dotsState.get().totals?.share ?? 1)),
    $selectedHex.listen((picked) => ringDot(map, picked)),
    () => map.off('style.load', redraw),
  ];

  return {
    dotAt: (point) => dotAt(map, point, pointer()),
    stop: () => stops.forEach((stop) => stop()),
  };
}
