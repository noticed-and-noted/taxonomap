/**
 * Place search as you type, shared by the header search and the near-me
 * panel: debounced, one geocoder request in flight, the previous one aborted.
 */
import { onScopeDispose, ref } from 'vue';
import { searchPlaces, type Place } from '~/lib/geocode';
import { debounce, SEARCH_DEBOUNCE_MS } from '~/lib/util/debounce';

/** Shorter queries match half the world, so they aren't sent. */
const MIN_QUERY_LENGTH = 2;

/** How long a search may load before it counts as slow, so the box can offer a way out. */
const SLOW_AFTER_MS = 5000;

/**
 * Whether a search is loading, and whether it has been loading for longer than SLOW_AFTER_MS.
 * Slowness counts from when loading began, so typing more doesn't restart the wait.
 * @returns The `loading` and `slow` flags, and `start` and `stop`.
 */
function useLoadingState() {
  const loading = ref(false);
  const slow = ref(false);
  let slowTimer: ReturnType<typeof setTimeout> | undefined;

  function start() {
    if (!loading.value) slowTimer = setTimeout(() => (slow.value = true), SLOW_AFTER_MS);
    loading.value = true;
  }

  function stop() {
    clearTimeout(slowTimer);
    loading.value = false;
    slow.value = false;
  }

  return { loading, slow, start, stop };
}

/**
 * Debounced place search state.
 * @returns The latest places, whether a search is pending, slow or failed, whether one has answered,
 * and `search` (debounced), `flush` (send a pending search now) and `reset`.
 */
export function usePlaceSearch() {
  const places = ref<Place[]>([]);
  const { loading, slow, start: startLoading, stop: stopLoading } = useLoadingState();
  const failed = ref(false);
  /** A search has answered since the last reset, so an empty list means "no places found". */
  const answered = ref(false);
  let abort: AbortController | undefined;

  const run = debounce(async (text: string) => {
    const controller = new AbortController();
    abort = controller;
    try {
      const found = await searchPlaces(text, controller.signal);
      if (controller.signal.aborted) return;
      places.value = found;
      answered.value = true;
    } catch (error) {
      // Aborted: a newer search (or a reset) has taken over.
      if (controller.signal.aborted || (error as Error).name === 'AbortError') return;
      places.value = [];
      failed.value = true;
    }
    stopLoading();
  }, SEARCH_DEBOUNCE_MS);

  function reset() {
    run.cancel();
    abort?.abort();
    places.value = [];
    stopLoading();
    failed.value = false;
    answered.value = false;
  }

  function search(text: string) {
    const trimmed = text.trim();
    if (trimmed.length < MIN_QUERY_LENGTH) {
      reset();
      return;
    }
    abort?.abort();
    failed.value = false;
    startLoading();
    run(trimmed);
  }

  onScopeDispose(reset);

  return { places, loading, slow, failed, answered, search, flush: run.flush, reset };
}
