import { onScopeDispose, ref } from 'vue';

const SECOND_MS = 1000;
/** Often enough for a bar to run down smoothly. */
const TICK_MS = 100;

/**
 * A countdown that keeps to the clock, so a tab left in the background can't gain time.
 * @param onEnd Called once when it reaches zero.
 */
export function useCountdown(seconds: number, onEnd: () => void) {
  const secondsLeft = ref(seconds);
  let timer: ReturnType<typeof setInterval> | undefined;

  /** Stops it where it is. */
  function stop() {
    clearInterval(timer);
  }

  /** Starts it from the top. */
  function start() {
    stop();
    const endsAt = Date.now() + seconds * SECOND_MS;
    secondsLeft.value = seconds;
    timer = setInterval(() => {
      secondsLeft.value = Math.max(0, (endsAt - Date.now()) / SECOND_MS);
      if (secondsLeft.value > 0) return;
      stop();
      onEnd();
    }, TICK_MS);
  }

  onScopeDispose(stop);

  return { secondsLeft, start, stop };
}
