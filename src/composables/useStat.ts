/** One stat of the Stats tab: loaded once its section nears the screen, and again for each new place. */
import { ref, shallowRef, watch, type Ref } from 'vue';
import { TooManySpeciesError } from '~/lib/stats/speciesLists';
import { useLatestLoad } from './useLatestLoad';
import { useSeen } from './useSeen';

/** Options for `useStat`. */
export interface StatOptions<Value> {
  /** The section on the page. */
  section: Readonly<Ref<Element | undefined>>;
  /** What the stat depends on, as text: a change loads it afresh. */
  inputs: () => string;
  load: (signal: AbortSignal) => Promise<Value>;
}

/**
 * @returns The stat (undefined until it arrives), what went wrong if it didn't, whether the place holds too many
 * species to work it out, and `reload`.
 */
export function useStat<Value>({ section, inputs, load }: StatOptions<Value>) {
  const isSeen = useSeen(section);
  const { error, run } = useLatestLoad();
  const value = shallowRef<Value>();
  const isTooLarge = ref(false);

  /** Loads the stat, telling a place that is too large apart from a failure. */
  async function loadValue(signal: AbortSignal) {
    try {
      const loaded = await load(signal);
      if (!signal.aborted) value.value = loaded;
    } catch (failure) {
      if (!(failure instanceof TooManySpeciesError)) throw failure;
      if (!signal.aborted) isTooLarge.value = true;
    }
  }

  function reload() {
    value.value = undefined;
    isTooLarge.value = false;
    return run(loadValue);
  }

  watch([isSeen, inputs], () => isSeen.value && void reload(), { immediate: true });

  return { value, error, isTooLarge, reload };
}
