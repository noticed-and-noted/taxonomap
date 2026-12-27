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
import { loadDotIndex } from '~/lib/map/dotTiles';
import { $dotsAttempt, $dotsDrawMap, $dotsState, $dotTileZoom } from '~/stores/dots';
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

/** Follows the stores until stopped. */
export function drawDots(map: MlMap): DotsDrawing {
  function draw() {
    if (!$dotsDrawMap.get() || !$dotsState.get().index) return;
    addDots(map, () => $dotTileZoom.get());
    ringDot(map, $selectedHex.get());
  }

  async function open() {
    setStatus('loading');
    try {
      $dotsState.set({ status: 'loading', index: await loadDotIndex() });
      draw();
    } catch {
      // The legend says so, and offers to try again.
      setStatus('failed');
    }
  }

  const follow = (isDrawn: boolean) => (isDrawn ? void open() : removeDots(map));
  map.on('style.load', draw);
  const stops = [
    followLoading(map),
    followZoom(map),
    $dotsDrawMap.subscribe(follow),
    // The cell picked goes with its layer: a dot isn't a hexagon.
    $dotsDrawMap.listen(clearHexSelection),
    $dotsAttempt.listen(() => follow($dotsDrawMap.get())),
    $ramp.listen(() => paintDots(map)),
    $selectedHex.listen((picked) => ringDot(map, picked)),
    () => map.off('style.load', draw),
  ];

  return {
    dotAt: (point) => dotAt(map, point, pointer()),
    stop: () => stops.forEach((stop) => stop()),
  };
}
