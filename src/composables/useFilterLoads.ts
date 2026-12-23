/**
 * One load for each of several filters, kept while its filter is still wanted: adding an area, or taking one away,
 * leaves the others' answers in place and asks GBIF only for what is new.
 */
import pLimit from 'p-limit';
import { computed, onScopeDispose, shallowRef, watch, type Ref } from 'vue';
import { classifyError, type OccurrenceFilter, type UiErrorKind } from '~/lib/gbif';

/** One filter's load: its data once in, or what went wrong; neither while it loads. */
export interface FilterLoad<Loaded> {
  data: Loaded | null;
  error: UiErrorKind | null;
}

/** Loads at once: bursts of parallel searches trip GBIF's rate limit. */
const CONCURRENCY = 2;

const LOADING = { data: null, error: null };

/**
 * @param filters The filters wanted now; empty for none.
 * @param load Answers one of them, watching its signal.
 * @returns `loads` in the filters' order, and `retry()` for the ones that failed.
 */
export function useFilterLoads<Loaded>(
  filters: Readonly<Ref<readonly OccurrenceFilter[]>>,
  load: (filter: OccurrenceFilter, signal: AbortSignal) => Promise<Loaded>,
) {
  const states = shallowRef(new Map<string, FilterLoad<Loaded>>());
  const controllers = new Map<string, AbortController>();
  const limit = pLimit(CONCURRENCY);
  const keys = computed(() => filters.value.map((filter) => JSON.stringify(filter)));

  /** Publishes one filter's state, as a new map so readers see it change. */
  function publish(key: string, state: FilterLoad<Loaded>) {
    states.value = new Map(states.value).set(key, state);
  }

  async function start(key: string, filter: OccurrenceFilter) {
    const controller = new AbortController();
    controllers.set(key, controller);
    publish(key, LOADING);
    try {
      // One dropped while it waited its turn asks nothing.
      const data = await limit(() => (controller.signal.aborted ? null : load(filter, controller.signal)));
      if (!controller.signal.aborted) publish(key, { data, error: null });
    } catch (failure) {
      if (!controller.signal.aborted) publish(key, { data: null, error: classifyError(failure) });
    }
  }

  /** Stops and forgets the loads whose filter is no longer wanted. */
  function dropUnwanted(wanted: readonly string[]) {
    for (const [key, controller] of controllers) {
      if (wanted.includes(key)) continue;
      controller.abort();
      controllers.delete(key);
    }
    states.value = new Map([...states.value].filter(([key]) => wanted.includes(key)));
  }

  watch(
    keys,
    (wanted) => {
      dropUnwanted(wanted);
      wanted.forEach((key, index) => {
        if (!controllers.has(key)) void start(key, filters.value[index]!);
      });
    },
    { immediate: true },
  );
  onScopeDispose(() => dropUnwanted([]));

  /** Tries the failed ones again. */
  function retry() {
    keys.value.forEach((key, index) => {
      if (states.value.get(key)?.error) void start(key, filters.value[index]!);
    });
  }

  const loads = computed((): FilterLoad<Loaded>[] => keys.value.map((key) => states.value.get(key) ?? LOADING));
  return { loads, retry };
}
