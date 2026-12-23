/** The first and last years each listed species was recorded in a place, looked up as its row shows. */
import { onScopeDispose, shallowRef, watch, type Ref } from 'vue';
import type { OccurrenceFilter } from '~/lib/gbif';
import { yearsRecorded } from '~/lib/stats/speciesLists';

/** A species' years, or null when they can't be told. */
type RowYears = Awaited<ReturnType<typeof yearsRecorded>>;

/**
 * @param place The place listed.
 * @param keys The species whose rows show.
 * @returns Each species' years; one still being looked up is missing.
 */
export function useRowYears(
  place: () => OccurrenceFilter,
  keys: () => readonly number[],
): Readonly<Ref<ReadonlyMap<number, RowYears>>> {
  const years = shallowRef<ReadonlyMap<number, RowYears>>(new Map());
  let asked = new Set<number>();
  let controller = new AbortController();

  /** Looks up one species, unless the place has changed since. */
  async function lookUp(key: number, { signal }: AbortController) {
    asked.add(key);
    // The row still shows its species, only without the year.
    const found = await yearsRecorded(place(), key, signal).catch(() => null);
    if (!signal.aborted) years.value = new Map(years.value).set(key, found);
  }

  watch(
    () => JSON.stringify(place()),
    () => {
      controller.abort();
      controller = new AbortController();
      asked = new Set();
      years.value = new Map();
    },
  );
  watch(
    [() => JSON.stringify(place()), keys],
    () => {
      for (const key of keys()) if (!asked.has(key)) void lookUp(key, controller);
    },
    { immediate: true },
  );
  onScopeDispose(() => controller.abort());

  return years;
}
