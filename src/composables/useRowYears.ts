/** The first and last years each listed species was recorded in a place, looked up as its row shows. */
import { onScopeDispose, shallowRef, watch, type Ref } from 'vue';
import type { OccurrenceFilter } from '~/lib/gbif';
import { yearsRecorded, type YearsRecorded } from '~/lib/stats/speciesLists';

/** A species' years, or null when they can't be told. */
type RowYears = YearsRecorded | null;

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

  /** Looks up several species at once, unless the place has changed since. */
  async function lookUp(unasked: readonly number[], { signal }: AbortController) {
    for (const key of unasked) asked.add(key);
    // The rows still show their species, only without the year.
    const found = await yearsRecorded(place(), unasked, signal).catch(() => new Map<number, YearsRecorded>());
    if (signal.aborted) return;
    years.value = new Map([...years.value, ...unasked.map((key) => [key, found.get(key) ?? null] as const)]);
  }

  /** Forgets the last place's years, and stops looking them up. */
  function forget() {
    controller.abort();
    controller = new AbortController();
    asked = new Set();
    years.value = new Map();
  }

  // One watcher, so a place and rows that change together are never looked up against the last place's.
  watch(
    [() => JSON.stringify(place()), keys] as const,
    ([placeNow], [placeBefore]) => {
      if (placeNow !== placeBefore) forget();
      const unasked = keys().filter((key) => !asked.has(key));
      if (unasked.length) void lookUp(unasked, controller);
    },
    { immediate: true },
  );
  onScopeDispose(() => controller.abort());

  return years;
}
