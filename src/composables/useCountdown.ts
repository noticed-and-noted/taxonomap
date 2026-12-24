import { onScopeDispose, ref, type Ref } from 'vue';

const SECOND_MS = 1000;

/**
 * A countdown in whole seconds.
 * @param onEnd Called as it reaches zero.
 * @returns The seconds left (null while stopped), and functions that start it and stop it.
 */
export function useCountdown(onEnd: () => void): {
  secondsLeft: Ref<number | null>;
  start: (seconds: number) => void;
  stop: () => void;
} {
  const secondsLeft = ref<number | null>(null);
  let timer: ReturnType<typeof setInterval> | undefined;

  function stop() {
    clearInterval(timer);
    secondsLeft.value = null;
  }

  function start(seconds: number) {
    stop();
    secondsLeft.value = seconds;
    // Counted from the clock: a hidden tab's timers are held back, and hiding it must not buy more time.
    const endsAt = Date.now() + seconds * SECOND_MS;
    timer = setInterval(() => {
      const left = Math.ceil((endsAt - Date.now()) / SECOND_MS);
      if (left > 0) {
        secondsLeft.value = left;
        return;
      }
      stop();
      onEnd();
    }, SECOND_MS / 4);
  }

  onScopeDispose(stop);

  return { secondsLeft, start, stop };
}
