/** Draws the dots on the page's map in Dots mode, as its stores ask. */
import type { Map as MlMap } from 'maplibre-gl';
import {
  addDots,
  DOT_SOURCE,
  dotAt,
  hideDots,
  REACH_PX,
  removeDots,
  ringDot,
  sizeDotTiles,
  type MapDot,
} from '~/lib/map/dotLayer';
import { dotTileZoom } from '~/lib/map/dotScale';
import { loadDotSet, type DotTotals } from '~/lib/map/dotTiles';
import { dotZoomOf } from '~/lib/map/dotZoom';
import { drawPolarDots, polarDotAt, removePolarDots } from '~/lib/map/polarDots';
import { $dotsAttempt, $dotsDrawMap, $dotSet, $dotsState, $dotTileZoom } from '~/stores/dots';
import { $selectedHex, clearHexSelection } from '~/stores/explorer';
import { $glowDraws } from '~/stores/hdr';
import { followPickedDot } from './followPickedDot';

/** A point on the map's canvas, in CSS px. */
type ScreenPoint = { x: number; y: number };

/** The dots on the page's map. */
export interface DotsDrawing {
  /** The dot at a point on the screen; none while the dots are off. */
  dotAt: (point: ScreenPoint) => MapDot | null;
  /** The dot nearest a point, from further off, for the keyboard, which can't point at one so exactly. */
  dotNear: (point: ScreenPoint) => MapDot | null;
  stop: () => void;
}

/** Tells of a change only: the glow follows it and has the map draw again, which would tell of `ready` again, for ever. */
function setStatus(status: 'loading' | 'ready' | 'failed'): void {
  const state = $dotsState.get();
  if (state.status !== status) $dotsState.set({ ...state, status });
}

const pointerReach = () => REACH_PX[window.matchMedia('(pointer: coarse)').matches ? 'coarse' : 'fine'];

/** How far around the crosshair the keyboard looks for a dot, in px, nearest first. */
const KEYBOARD_REACHES_PX = [3, 10, 20, 40] as const;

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

/** Keeps the zoom of the tiles the dots are drawn from, for the map and the legend, until stopped. */
function followZoom(map: MlMap): () => void {
  $dotTileZoom.set(dotTileZoom(dotZoomOf(map)));
  // Not only on `zoom`: panning a globe changes its zoom too.
  const onMove = () => {
    $dotTileZoom.set(dotTileZoom(dotZoomOf(map), $dotTileZoom.get()));
    sizeDotTiles(map, $dotTileZoom.get());
  };
  map.on('move', onMove);
  return () => map.off('move', onMove);
}

/** Draws the dots past the end of the tiles in the others' colours, with the picked one ringed. */
function drawPoles(map: MlMap): void {
  const { name, totals } = $dotsState.get();
  const { poles = [], share = 1 } = totals ?? {};
  drawPolarDots(map, poles, {
    name,
    tileZoom: $dotTileZoom.get(),
    share,
    picked: $selectedHex.get(),
    isHidden: $glowDraws.get(),
  });
}

/** Takes every dot off the map. */
function clear(map: MlMap): void {
  removePolarDots(map);
  removeDots(map);
}

/** The dot at a point on the screen, wherever on the globe. */
function findDot(map: MlMap, point: ScreenPoint, reach: number): MapDot | null {
  return dotAt(map, point, reach) ?? polarDotAt(map, $dotsState.get().totals?.poles ?? [], point, reach);
}

/** The first dot found as the reach widens. */
function findNearDot(map: MlMap, point: ScreenPoint): MapDot | null {
  for (const reach of KEYBOARD_REACHES_PX) {
    const dot = findDot(map, point, reach);
    if (dot) return dot;
  }
  return null;
}

/** Follows the picked dot, the glow and the zoom of the tiles, which change how the dots are drawn, until stopped. */
function followLook(map: MlMap): () => void {
  const stops = [
    $selectedHex.listen((picked) => {
      ringDot(map, picked);
      drawPoles(map);
    }),
    $dotTileZoom.listen(() => drawPoles(map)),
    $glowDraws.listen((isHidden) => {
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
  addDots(map, { name, share: totals.share, isHidden: $glowDraws.get() }, () => $dotTileZoom.get());
  ringDot(map, $selectedHex.get());
  drawPoles(map);
}

/** Swaps in a set's dots. */
function show(map: MlMap, name: string, totals: DotTotals): void {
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
    if (!totals) throw new Error(`Dots: the bake has no set named ${name}`);
    if (isWanted()) show(map, name, totals);
  } catch {
    // The key says so, and offers to try again. The last set's dots would pass for this one's.
    if (!isWanted()) return;
    clear(map);
    $dotsState.set({ status: 'failed', name, totals: null });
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
    followPickedDot(map),
    () => map.off('style.load', redraw),
  ];

  return {
    dotAt: (point) => findDot(map, point, pointerReach()),
    dotNear: (point) => findNearDot(map, point),
    stop: () => stops.forEach((stop) => stop()),
  };
}
