/** Each listed species' records in a year against a usual one, asked for as rows come into view, many at a time. */
import { onScopeDispose, shallowRef, watch } from 'vue';
import { speciesYearCounts, type OccurrenceFilter } from '~/lib/gbif';
import { againstUsual, type AgainstUsual } from '~/lib/gis/figures';

/** Options for `useSpeciesYears`. */
export interface SpeciesYearsOptions {
  /** The place; null for nothing to load. */
  filter: () => OccurrenceFilter | null;
  year: () => number;
  /** The species in view. */
  keys: () => readonly number[];
}

/** How long the rows must hold still, in ms, so scrolling past doesn't ask for each. */
const SETTLE = 200;

type YearRecords = ReadonlyMap<number, number>;

/**
 * @returns `figureOf(key)`: a species' records in the year and a usual one; undefined until they load.
 */
export function useSpeciesYears({ filter, year, keys }: SpeciesYearsOptions) {
  const years = shallowRef(new Map<number, YearRecords>());
  const asked = new Set<number>();
  let controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;

  async function load() {
    const place = filter();
    const wanted = keys().filter((key) => !asked.has(key));
    if (!place || !wanted.length) return;
    const { signal } = controller;
    wanted.forEach((key) => asked.add(key));
    try {
      const counts = await speciesYearCounts(wanted, place, signal);
      if (signal.aborted) return;
      const found = wanted.map((key) => [key, counts.get(key)?.years ?? new Map<number, number>()] as const);
      years.value = new Map([...years.value, ...found]);
    } catch {
      // Left blank, and asked for again when the rows next come into view.
      if (!signal.aborted) wanted.forEach((key) => asked.delete(key));
    }
  }

  function forget() {
    controller.abort();
    controller = new AbortController();
    asked.clear();
    years.value = new Map();
  }

  watch(() => JSON.stringify(filter()), forget, { flush: 'sync' });
  watch(
    [() => keys().join(), () => JSON.stringify(filter())],
    () => {
      clearTimeout(timer);
      timer = setTimeout(() => void load(), SETTLE);
    },
    { immediate: true },
  );
  onScopeDispose(() => {
    clearTimeout(timer);
    controller.abort();
  });

  function figureOf(key: number): AgainstUsual | undefined {
    const recorded = years.value.get(key);
    return recorded && againstUsual(year(), (each) => recorded.get(each) ?? 0);
  }

  return { figureOf };
}
