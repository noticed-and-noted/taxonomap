/**
 * Record counts for each option of a filter group's checkbox lists (continents, record types), for the filter the
 * map shows. One GBIF facet request each time the fields or the filter change, counted with `facetMultiselect`, so
 * ticking an option leaves the others their counts.
 */
import { useStore } from '@nanostores/vue';
import { ref, watch, type Ref } from 'vue';
import { occurrenceFacets, type FacetField } from '~/lib/gbif';
import { $occurrenceFilter } from '~/stores/filters';
import { useLatestLoad } from './useLatestLoad';

/** Each field's counts by option value ("EUROPE", "HUMAN_OBSERVATION"). */
export type FacetCounts = Partial<Record<FacetField, Record<string, number>>>;

/**
 * @param fields The fields to count, or an empty list to load nothing (the group isn't showing).
 * @returns The latest counts (empty until they arrive, and while a new filter is counted).
 */
export function useFacetCounts(fields: () => readonly FacetField[]): Ref<FacetCounts> {
  const filter = useStore($occurrenceFilter);
  const counts = ref<FacetCounts>({});
  const { run, cancel } = useLatestLoad();

  async function load() {
    const wanted = fields();
    counts.value = {};
    if (!wanted.length) return cancel();
    await run(async (signal) => {
      // The client rejects once the signal aborts, so an answer here is the latest run's.
      const { facets } = await occurrenceFacets(filter.value, wanted, { multiselect: true, signal });
      counts.value = Object.fromEntries(
        wanted.map((field) => [
          field,
          Object.fromEntries((facets[field] ?? []).map((entry) => [entry.name, entry.count])),
        ]),
      );
    });
  }

  watch([() => fields().join(), () => JSON.stringify(filter.value)], () => void load(), { immediate: true });
  return counts;
}
