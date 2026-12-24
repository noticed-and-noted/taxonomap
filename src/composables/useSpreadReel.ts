/** Runs Year Zero's map through the years, a step at a time, and stops it on one. */
import { ref } from 'vue';
import { prefersReducedMotion } from '~/stores/reading';
import { usePlayback } from './usePlayback';

/** How long each year shows: quick enough to feel like a film, slow enough to see where it spreads. */
export const REEL_YEAR_MS = 200;

/**
 * A reel of years.
 * @param isReady Whether the map has the last year drawn.
 */
export function useSpreadReel(isReady: () => boolean) {
  const year = ref(0);
  let lastYear = 0;
  let onEnd: (() => void) | undefined;

  const { isPlaying, toggle, pause } = usePlayback(step, isReady, () => REEL_YEAR_MS);

  function step() {
    year.value++;
    if (year.value >= lastYear) finish();
  }

  function finish() {
    pause();
    onEnd?.();
  }

  /** Stops where it is and shows one year. */
  function show(shownYear: number) {
    pause();
    year.value = shownYear;
  }

  /** Plays from one year to another, then calls `ended`; with reduced motion it goes straight to the end. */
  function play(from: number, to: number, ended?: () => void) {
    show(prefersReducedMotion() ? to : from);
    lastYear = to;
    onEnd = ended;
    if (year.value >= to) finish();
    else toggle();
  }

  return { year, isPlaying, play, show };
}
