/**
 * Loads Migration's months into `$migrationMonths` while Analyse shows Migration for a species (and its measure's
 * baseline with them), and clears them otherwise, so the map keeps its colours when the phone sheet is closed.
 */
import { useStore } from '@nanostores/vue';
import { computed, onScopeDispose, watch } from 'vue';
import { baselineFilter, recordsByMonth } from '~/lib/analyse/months';
import { $analyseGroup, $analyseMeasure, $analyseView } from '~/stores/analyse';
import { $analyseFilter } from '~/stores/map-filter';
import { $migrationMonths } from '~/stores/migration';
import { useLatestLoad } from './useLatestLoad';

/** Keeps `$migrationMonths` in step with Analyse; returns the load's `loading` and `error`. */
export function useMigrationMonths() {
  const analyseFilter = useStore($analyseFilter);
  const view = useStore($analyseView);
  const measure = useStore($analyseMeasure);
  const group = useStore($analyseGroup);
  const { loading, error, run, cancel } = useLatestLoad();

  /** The species' records and the baseline to load; null when Migration isn't showing. */
  const request = computed(() => {
    if (view.value !== 'migration' || !analyseFilter.value) return null;
    const baseline = baselineFilter(measure.value, analyseFilter.value, group.value?.key ?? null);
    const needsBaseline = measure.value === 'group' || measure.value === 'world';
    // Without the group known yet, the group share has nothing to divide by, so it shows plain records meanwhile.
    const shown = needsBaseline && !baseline ? 'none' : measure.value;
    return { filter: analyseFilter.value, baseline, measure: shown };
  });

  watch(
    () => JSON.stringify(request.value),
    () => {
      const current = request.value;
      // The last months stay up while new ones load, so the bars don't drop to a placeholder on every change.
      if (!current) {
        // A load still under way would put the last species' months back once it lands.
        cancel();
        $migrationMonths.set(null);
        return;
      }
      void run(async (signal) => {
        const [species, baseline] = await Promise.all([
          recordsByMonth(current.filter, signal),
          current.baseline ? recordsByMonth(current.baseline, signal) : null,
        ]);
        if (!signal.aborted) $migrationMonths.set({ species, baseline, measure: current.measure });
      });
    },
    { immediate: true },
  );
  onScopeDispose(() => $migrationMonths.set(null));

  return { loading, error };
}
