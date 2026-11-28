/**
 * Loads what Spread's adjusted heat map and bars compare the species with: every species' records each year (into
 * `$spreadWorldTotals`) and the group's records per cell each year (into `$spreadGroupCounts`), each only while a
 * setting needs it.
 */
import { useStore } from '@nanostores/vue';
import { computed, onScopeDispose, watch, type ComputedRef } from 'vue';
import { loadCountsByYear } from '~/lib/analyse/spread';
import { allRecordsByYear } from '~/lib/analyse/years';
import type { OccurrenceFilter } from '~/lib/gbif';
import {
  $analyseGroup,
  $analyseView,
  $analyseYears,
  $spreadHeat,
  $analyseMeasure,
  yearsIncluded,
} from '~/stores/analyse';
import { $analyseFilter } from '~/stores/map-filter';
import { $spreadGroupCounts, $spreadWorldTotals } from '~/stores/spread';
import { useLatestLoad } from './useLatestLoad';

/** What a baseline is loaded for: the species' records without years, and the years. */
interface BaselineRequest {
  filter: OccurrenceFilter;
  range: readonly [number, number];
}

/** Keeps Spread's baselines in step with its settings. */
export function useSpreadBaselines() {
  const analyseFilter = useStore($analyseFilter);
  const view = useStore($analyseView);
  const years = useStore($analyseYears);
  const isHeat = useStore($spreadHeat);
  const adjustment = useStore($analyseMeasure);
  const group = useStore($analyseGroup);

  /** The species' records in Spread, without years; null when Spread isn't showing. */
  const request = computed((): BaselineRequest | null => {
    if (view.value !== 'spread' || !analyseFilter.value) return null;
    const { year: _years, ...filter } = analyseFilter.value;
    return { filter, range: yearsIncluded(years.value) };
  });
  const heatAdjustment = computed(() => (isHeat.value ? adjustment.value : 'none'));

  keepLoaded(
    computed(() => (heatAdjustment.value === 'world' ? request.value : null)),
    (current, signal) => allRecordsByYear(current.filter, current.range, signal),
    (found) => $spreadWorldTotals.set(found),
  );
  keepLoaded(
    computed(() => {
      if (heatAdjustment.value !== 'group' || !group.value || !request.value) return null;
      return { ...request.value, filter: { ...request.value.filter, taxonKey: group.value.key } };
    }),
    (current, signal) => loadCountsByYear(current.filter, current.range, signal),
    (found) => $spreadGroupCounts.set(found),
  );
}

/** Loads into a store whenever the request changes, and empties it (null) while loading or with no request. */
function keepLoaded<Loaded>(
  request: ComputedRef<BaselineRequest | null>,
  load: (current: BaselineRequest, signal: AbortSignal) => Promise<Loaded>,
  store: (loaded: Loaded | null) => void,
) {
  const { run, cancel } = useLatestLoad();
  watch(
    () => JSON.stringify(request.value),
    () => {
      store(null);
      cancel();
      const current = request.value;
      if (!current) return;
      void run(async (signal) => {
        const found = await load(current, signal);
        if (!signal.aborted) store(found);
      });
    },
    { immediate: true },
  );
  onScopeDispose(() => store(null));
}
