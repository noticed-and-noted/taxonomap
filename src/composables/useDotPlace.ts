/**
 * The records at the picked dot's place. One request says how many there are and brings the first few whole, which is
 * all a quiet place needs. A busy one asks once more, for its species, sources and years, and how many of its records
 * are only rounded to a square of a grid.
 */
import { useStore } from '@nanostores/vue';
import { computed, onScopeDispose, shallowRef, watch } from 'vue';
import {
  namedOccurrenceFacets,
  occurrenceCount,
  searchOccurrences,
  type NamedFacetCount,
  type Occurrence,
  type OccurrenceFilter,
} from '~/lib/gbif';
import {
  byDecade,
  commonGridSide,
  gridUncertainties,
  isMostlyRounded,
  squareAround,
  type DecadeCount,
} from '~/lib/map/dotPlace';
import { topSpecies, type SpeciesRow } from '~/lib/species/groups';
import { $roundedSquare } from '~/stores/dots';
import { $selectedHex } from '~/stores/explorer';
import { $resultsFilter } from '~/stores/filters';
import { useLatestLoad } from './useLatestLoad';

/** The most records listed one by one; a place with more is summed up instead. */
export const LISTED_RECORDS = 20;
const SPECIES_SHOWN = 20;
const SOURCES_SHOWN = 6;
/** More years than any place has. */
const MOST_YEARS = 500;

/** A place with too many records to list. */
export interface BusyPlace {
  speciesTotal: number;
  species: SpeciesRow[];
  sources: NamedFacetCount[];
  decades: DecadeCount[];
  /** The first year with a record. */
  since: number | null;
  /** The grid square most of its records are rounded to: its side in metres, and how many of them. */
  square: { sideM: number; records: number } | null;
}

/** The square a busy place is the middle of, if most of its records say so, as the first few suggest. */
async function loadSquare(place: OccurrenceFilter, sample: readonly Occurrence[], count: number, signal: AbortSignal) {
  const sideM = commonGridSide(sample);
  if (sideM === null) return null;
  const records = await occurrenceCount({ ...place, uncertaintyRangeM: gridUncertainties(sideM) }, signal);
  return isMostlyRounded(records, count) ? { sideM, records } : null;
}

async function loadBusy(
  place: OccurrenceFilter,
  sample: readonly Occurrence[],
  count: number,
  signal: AbortSignal,
): Promise<BusyPlace> {
  const [{ facets, distinct }, square] = await Promise.all([
    namedOccurrenceFacets(place, ['speciesKey', 'datasetKey', 'year'], {
      limits: { speciesKey: SPECIES_SHOWN, datasetKey: SOURCES_SHOWN, year: MOST_YEARS },
      distinct: ['speciesKey'],
      signal,
    }),
    loadSquare(place, sample, count, signal),
  ]);
  const species = await topSpecies(place, { known: facets.speciesKey, signal });
  const decades = byDecade(facets.year);
  const years = facets.year.map(({ name }) => Number(name));
  return {
    speciesTotal: distinct?.speciesKey ?? 0,
    species,
    sources: facets.datasetKey,
    decades,
    since: years.length ? Math.min(...years) : null,
    square,
  };
}

/** What the panel shows of the place, once known. */
interface DotPlace {
  count: number;
  records: Occurrence[];
  busy: BusyPlace | null;
}

/** Follows the picked dot. */
export function useDotPlace() {
  const filter = useStore($resultsFilter);
  const picked = useStore($selectedHex);
  const { loading, error, run, cancel } = useLatestLoad();
  const place = shallowRef<DotPlace | null>(null);

  async function load() {
    const area = filter.value;
    place.value = null;
    $roundedSquare.set(null);
    if (!picked.value || !area) return cancel();
    const middle = picked.value;
    await run(async (signal) => {
      const { count, results } = await searchOccurrences(area, LISTED_RECORDS, signal);
      const busy = count > LISTED_RECORDS ? await loadBusy(area, results, count, signal) : null;
      if (signal.aborted) return;
      place.value = { count, records: results, busy };
      if (busy?.square) $roundedSquare.set(squareAround(middle, busy.square.sideM));
    });
  }

  watch(() => JSON.stringify(filter.value), load, { immediate: true });
  onScopeDispose(() => $roundedSquare.set(null));

  return { isLoading: computed(() => loading.value || !place.value), error, place, reload: load };
}
