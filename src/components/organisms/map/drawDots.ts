/** Draws the dots trial on the page's map while it is on, as its stores ask. */
import type { Map as MlMap } from 'maplibre-gl';
import { addDots, DOT_SOURCE, dotAt, paintDots, removeDots, type MapDot } from '~/lib/map/dotLayer';
import { dotTileZoom } from '~/lib/map/dotScale';
import { loadDotIndex } from '~/lib/map/dotTiles';
import { $dotsAttempt, $dotsDrawMap, $dotsState, $dotTileZoom } from '~/stores/dots';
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

/** Keeps the zoom of the tiles the dots are drawn from, for the legend, until stopped. */
function followZoom(map: MlMap): () => void {
  const onZoom = () => $dotTileZoom.set(dotTileZoom(map.getZoom()));
  onZoom();
  map.on('zoom', onZoom);
  return () => map.off('zoom', onZoom);
}

/** Follows the stores until stopped. */
export function drawDots(map: MlMap): DotsDrawing {
  function draw() {
    if ($dotsDrawMap.get() && $dotsState.get().index) addDots(map);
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
    $dotsAttempt.listen(() => follow($dotsDrawMap.get())),
    $ramp.listen(() => paintDots(map)),
    () => map.off('style.load', draw),
  ];

  return {
    dotAt: (point) => dotAt(map, point, pointer()),
    stop: () => stops.forEach((stop) => stop()),
  };
}
