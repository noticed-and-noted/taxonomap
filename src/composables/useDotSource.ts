/** Which dataset most of a shared dot's records come from, if one holds a clear majority: it often explains a lone bright dot. */
import { useStore } from '@nanostores/vue';
import { shallowRef, watch } from 'vue';
import { namedOccurrenceFacets } from '~/lib/gbif';
import { $resultsFilter } from '~/stores/filters';
import { $hexGeometry } from '~/stores/map-messages';
import { useLatestLoad } from './useLatestLoad';

/** The least share of the records worth naming one dataset for. */
const CLEAR_MAJORITY = 0.6;

/** A dataset, by its GBIF key. */
export interface DotSource {
  key: string;
  title: string;
}

/** Follows the picked dot. */
export function useDotSource() {
  const filter = useStore($resultsFilter);
  const { loading, run, cancel } = useLatestLoad();
  const source = shallowRef<DotSource | null>(null);

  async function load() {
    source.value = null;
    const area = filter.value;
    if (!area || !$hexGeometry.get()) return cancel();
    // A failure only leaves the line out.
    await run(async (signal) => {
      const { count, facets } = await namedOccurrenceFacets(area, ['datasetKey'], { facetLimit: 1, signal });
      const [most] = facets.datasetKey;
      if (signal.aborted || !most?.label || most.count < count * CLEAR_MAJORITY) return;
      source.value = { key: most.name, title: most.label };
    });
  }

  watch(() => JSON.stringify(filter.value), load, { immediate: true });
  return { source, isLoading: loading };
}
