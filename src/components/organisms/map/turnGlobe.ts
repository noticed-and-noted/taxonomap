/** Turns the globe slowly behind Dots' title screen, until the viewer takes hold of it or puts the title away. */
import type { Map as MlMap } from 'maplibre-gl';
import { $dotsIntroOpen } from '~/stores/dots-intro';
import { prefersReducedMotion } from '~/stores/reading';

/** Where the turn starts: Europe and Africa, with the light of both hemispheres in view. */
const START = { center: [10, 25] as [number, number], zoom: 2 };
const NARROW_ZOOM = 1.4;
/** Keeps the globe clear of the title: to its right, or on a narrow screen above it, as shares of the map's size. */
const CLEAR_OF_TITLE = { left: 0.36, bottom: 0.34 } as const;
const NARROW_PX = 768;
const NO_PADDING = { top: 0, right: 0, bottom: 0, left: 0 };
const SETTLE_MS = 800;
/** Each leg is under half a turn, as the map would take the shorter way round. */
const LEG_DEGREES = 120;
const LEG_MS = 80_000;
const HANDS_ON = ['mousedown', 'touchstart', 'wheel'] as const;

function besideTitle(map: MlMap) {
  const { clientWidth, clientHeight } = map.getContainer();
  return clientWidth < NARROW_PX
    ? { ...START, zoom: NARROW_ZOOM, padding: { ...NO_PADDING, bottom: clientHeight * CLEAR_OF_TITLE.bottom } }
    : { ...START, padding: { ...NO_PADDING, left: clientWidth * CLEAR_OF_TITLE.left } };
}

/** Starts as the title screen opens and settles as it goes, once the style is in: the globe's projection comes with it. */
function followTitle(map: MlMap, start: () => void, settle: () => void): () => void {
  let isReady = false;
  map.once('style.load', () => {
    isReady = true;
    if ($dotsIntroOpen.get()) start();
  });
  return $dotsIntroOpen.listen((isOpen) => {
    if (isReady) (isOpen ? start : settle)();
  });
}

/** Follows the title screen until stopped. */
export function turnGlobe(map: MlMap): () => void {
  let isTurning = false;

  const turnOn = () => {
    if (!isTurning) return;
    const { lng, lat } = map.getCenter();
    map.easeTo({ center: [lng + LEG_DEGREES, lat], duration: LEG_MS, easing: (share) => share });
  };
  const start = () => {
    map.jumpTo(besideTitle(map));
    if (prefersReducedMotion()) return;
    isTurning = true;
    map.on('moveend', turnOn);
    turnOn();
  };
  const stop = () => {
    if (!isTurning) return;
    isTurning = false;
    map.off('moveend', turnOn);
    map.stop();
  };

  HANDS_ON.forEach((name) => map.on(name, stop));
  const settle = () => {
    stop();
    // A flight that cuts in (Start near me) would else keep what padding was left, and land off centre.
    map.once('moveend', () => map.setPadding(NO_PADDING));
    map.easeTo({ padding: NO_PADDING, duration: prefersReducedMotion() ? 0 : SETTLE_MS });
  };
  const stopFollowing = followTitle(map, start, settle);
  return () => {
    stopFollowing();
    stop();
    HANDS_ON.forEach((name) => map.off(name, stop));
  };
}
