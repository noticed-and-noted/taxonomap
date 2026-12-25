/** The Species tab's lists for what a panel is on, each loaded once something shows it and kept until the panel moves. */
import { computed, ref, watch } from 'vue';
import type { OccurrenceFilter } from '~/lib/gbif';
import { MOST_LISTED_SPECIES } from '~/lib/gis/figures';
import { loadSpeciesList, SPECIES_LISTS, type ListRequest, type SpeciesList } from '~/lib/gis/speciesLists';
import { useSettledLoad } from './useSettledLoad';

/** Options for `useSpeciesLists`. */
export interface SpeciesListsOptions {
  filter: () => OccurrenceFilter | null;
  /** How many species the place has; undefined until that is known, when nothing loads. */
  speciesCount: () => number | undefined;
  /** The lists showing now. */
  shown: () => readonly SpeciesList[];
}

/**
 * @returns `lists`, each with its species, what went wrong and `retry`; and `isTooLarge`, when the place has too many
 *   species for any but the most recorded to be listed.
 */
export function useSpeciesLists({ filter, speciesCount, shown }: SpeciesListsOptions) {
  const asked = ref(new Set<SpeciesList>());
  const isTooLarge = computed(() => (speciesCount() ?? 0) > MOST_LISTED_SPECIES);

  watch(
    () => JSON.stringify(filter()),
    () => (asked.value = new Set(shown())),
  );
  watch(shown, (now) => (asked.value = new Set([...asked.value, ...now])), { immediate: true });

  /** What to ask for a list; null while it isn't wanted or can't be had. */
  function requestFor(list: SpeciesList): ListRequest | null {
    const place = filter();
    const isPossible = speciesCount() !== undefined && (list === 'found' || !isTooLarge.value);
    if (!place || !isPossible || !asked.value.has(list)) return null;
    return { list, filter: place, isWhole: !isTooLarge.value };
  }

  const loads = SPECIES_LISTS.map(
    (list) => [list, useSettledLoad({ input: () => requestFor(list), load: loadSpeciesList })] as const,
  );
  return { lists: new Map(loads), isTooLarge };
}

/** What `useSpeciesLists` gives out. */
export type SpeciesLists = ReturnType<typeof useSpeciesLists>;
