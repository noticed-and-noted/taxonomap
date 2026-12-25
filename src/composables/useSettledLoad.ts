/** A value loaded for what a panel is on, once that has held still, and again each time it changes. */
import { shallowRef, watch, type Ref } from 'vue';
import { useLatestLoad } from './useLatestLoad';

/** Options for `useSettledLoad`. */
export interface SettledLoadOptions<Input, Value> {
  /** What to load for; null or false for nothing now. One that reads the same as the last loads nothing new. */
  input: () => Input | null | false;
  load: (input: Input, signal: AbortSignal) => Promise<Value>;
  /** How long, in ms, the input must hold still first; none when left out. */
  settle?: () => number;
}

const pause = (duration: number) => new Promise((resolve) => setTimeout(resolve, duration));

/**
 * @returns The value (undefined until it arrives), what went wrong if it didn't, and `retry`.
 */
export function useSettledLoad<Input, Value>({ input, load, settle }: SettledLoadOptions<Input, Value>) {
  const value: Ref<Value | undefined> = shallowRef();
  const { error, run, cancel } = useLatestLoad();

  async function start(signal: AbortSignal) {
    const wait = settle?.() ?? 0;
    if (wait) await pause(wait);
    const wanted = input();
    if (signal.aborted || !wanted) return;
    const loaded = await load(wanted, signal);
    if (!signal.aborted) value.value = loaded;
  }

  function retry() {
    value.value = undefined;
    error.value = null;
    if (!input()) cancel();
    else void run(start);
  }

  watch(() => JSON.stringify(input()), retry, { immediate: true });

  return { value, error, retry };
}
