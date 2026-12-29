/** The dataset with the most of a shared dot's records: it often explains a lone bright dot. */
import { useStore } from '@nanostores/vue';
import { shallowRef, watch } from 'vue';
import { namedOccurrenceFacets } from '~/lib/gbif';
import { $resultsFilter } from '~/stores/filters';
import { $hexGeometry } from '~/stores/map-messages';
import { useLatestLoad } from './useLatestLoad';

/** A dataset has most of the records with more than this share of them. */
const HALF = 0.5;

/** A dataset, by its GBIF key. */
export interface DotSource {
  key: string;
  title: string;
  /** Whether most of the records are its; if not, others may have as many. */
  hasMost: boolean;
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
      if (signal.aborted || !most?.label) return;
      source.value = { key: most.name, title: most.label, hasMost: most.count > count * HALF };
    });
  }

  watch(() => JSON.stringify(filter.value), load, { immediate: true });
  return { source, isLoading: loading };
}
