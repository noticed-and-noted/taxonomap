/** Draws the dots trial on the page's map while it is on, as its stores ask. */
import type { Map as MlMap } from 'maplibre-gl';
import {
  addDots,
  DOT_SOURCE,
  dotAt,
  hideDots,
  paintDots,
  REACH_PX,
  removeDots,
  ringDot,
  sizeDotTiles,
  type MapDot,
} from '~/lib/map/dotLayer';
import { dotTileZoom, globeDotZoom } from '~/lib/map/dotScale';
import { loadDotSet, type DotTotals } from '~/lib/map/dotTiles';
import { drawPolarDots, polarDotAt, removePolarDots } from '~/lib/map/polarDots';
import { $dotsAttempt, $dotsDrawMap, $dotSet, $dotsState, $dotTileZoom, $missingDotSets } from '~/stores/dots';
import { $selectedHex, clearHexSelection } from '~/stores/explorer';
import { $hdrDraws } from '~/stores/hdr';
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

/** Draws the dots past the end of the tiles in the others' colours, with the picked one ringed. */
function drawPoles(map: MlMap): void {
  const { poles = [], share = 1 } = $dotsState.get().totals ?? {};
  drawPolarDots(map, poles, {
    tileZoom: $dotTileZoom.get(),
    share,
    picked: $selectedHex.get(),
    isHidden: $hdrDraws.get(),
  });
}

/** Takes every dot off the map. */
function clear(map: MlMap): void {
  removePolarDots(map);
  removeDots(map);
}

/** The dot at a point on the screen, wherever on the globe. */
function findDot(map: MlMap, point: { x: number; y: number }): MapDot | null {
  const kind = pointer();
  return dotAt(map, point, kind) ?? polarDotAt(map, $dotsState.get().totals?.poles ?? [], point, REACH_PX[kind]);
}

/** Follows the picked dot, the ramp and the zoom of the tiles, which change how the dots are drawn, until stopped. */
function followLook(map: MlMap): () => void {
  const stops = [
    $ramp.listen(() => {
      paintDots(map, $dotsState.get().totals?.share ?? 1);
      drawPoles(map);
    }),
    $selectedHex.listen((picked) => {
      ringDot(map, picked);
      drawPoles(map);
    }),
    $dotTileZoom.listen(() => drawPoles(map)),
    $hdrDraws.listen((isHidden) => {
      hideDots(map, $dotsState.get().totals?.share ?? 1, isHidden);
      drawPoles(map);
    }),
  ];
  return () => stops.forEach((stop) => stop());
}

/** Puts the dots on the map once the list of files of the set asked for is in. */
function draw(map: MlMap): void {
  const { name, totals } = $dotsState.get();
  if (!totals || name !== $dotSet.get()) return;
  addDots(map, { name, share: totals.share, isHidden: $hdrDraws.get() }, () => $dotTileZoom.get());
  ringDot(map, $selectedHex.get());
  drawPoles(map);
}

/** Swaps in a set's dots, or gives the map back to the hexagons if the bake has none. */
function show(map: MlMap, name: string, totals: DotTotals | null): void {
  if (!totals) {
    $missingDotSets.set([...$missingDotSets.get(), name]);
    return;
  }
  clear(map);
  $dotsState.set({ status: 'loading', name, totals });
  draw(map);
}

/** Loads the set of dots asked for and shows it, or takes the dots off for none. */
async function follow(map: MlMap, name: string | null): Promise<void> {
  if (name === null) {
    clear(map);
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
    followLook(map),
    () => map.off('style.load', redraw),
  ];

  return {
    dotAt: (point) => findDot(map, point),
    stop: () => stops.forEach((stop) => stop()),
  };
}
