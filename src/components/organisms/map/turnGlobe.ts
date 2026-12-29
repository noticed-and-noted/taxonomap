/** Turns the globe slowly behind Dots' title screen, until the viewer takes hold of it or puts the title away. */
import type { Map as MlMap } from 'maplibre-gl';
import { $dotsIntroOpen } from '~/stores/dots-intro';
import { prefersReducedMotion } from '~/stores/reading';

/** Where the turn starts: Europe and Africa, with the light of both hemispheres in view. */
const START = { center: [10, 25] as [number, number], zoom: 1.8 };
/** Each leg is under half a turn, as the map would take the shorter way round. */
const LEG_DEGREES = 120;
const LEG_MS = 80_000;
const HANDS_ON = ['mousedown', 'touchstart', 'wheel'] as const;

/** Follows the title screen until stopped. */
export function turnGlobe(map: MlMap): () => void {
  let isTurning = false;

  const turnOn = () => {
    if (!isTurning) return;
    const { lng, lat } = map.getCenter();
    map.easeTo({ center: [lng + LEG_DEGREES, lat], duration: LEG_MS, easing: (share) => share });
  };
  const start = () => {
    map.jumpTo(START);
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
  // The globe's projection comes with the style, and a move before it breaks.
  let isReady = false;
  const sync = () => {
    if (!isReady) return;
    if ($dotsIntroOpen.get()) start();
    else stop();
  };
  map.once('style.load', () => {
    isReady = true;
    sync();
  });
  const stopListening = $dotsIntroOpen.listen(sync);
  return () => {
    stopListening();
    stop();
    HANDS_ON.forEach((name) => map.off(name, stop));
  };
}
