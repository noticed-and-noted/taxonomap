/**
 * Loads Spread while Analyse shows it for a species, and clears it otherwise, so the map keeps the spread when the
 * phone sheet is closed: the whole-world picture into `$spreadSummary`, then Spread's own cells for the tiles the map
 * shows, and more as it moves to new ones (see `showSpreadTiles`).
 */
import { useStore } from '@nanostores/vue';
import { computed, onScopeDispose, ref, watch } from 'vue';
import { loadSpreadSummary } from '~/lib/analyse/spread';
import { classifyError, type UiErrorKind } from '~/lib/gbif';
import { $analyseView, $analyseYears, yearsIncluded } from '~/stores/analyse';
import { $analyseFilter } from '~/stores/map-filter';
import { $shareOpen } from '~/stores/share';
import { $spreadSummary, $spreadViewTiles, $spreadYear } from '~/stores/spread';
import { resetSpreadTiles, showSpreadTiles } from '~/stores/spread-tiles';
import { useLatestLoad } from './useLatestLoad';

/** Keeps Spread loaded in step with Analyse and the map's view; returns the load's `loading` and `error`. */
export function useSpreadCells() {
  const analyseFilter = useStore($analyseFilter);
  const view = useStore($analyseView);
  const years = useStore($analyseYears);
  const viewTiles = useStore($spreadViewTiles);
  const isShareOpen = useStore($shareOpen);
  const spreadYear = useStore($spreadYear);
  const { loading, error: summaryError, run, cancel } = useLatestLoad();
  const tilesError = ref<UiErrorKind | null>(null);

  /** The records to look through, without years: each tile holds every year. Null when Spread isn't showing. */
  const request = computed(() => {
    if (view.value !== 'spread' || !analyseFilter.value) return null;
    const { year: _years, ...filter } = analyseFilter.value;
    return { filter, range: yearsIncluded(years.value) };
  });

  /** Loads the cells in the tiles the map shows, noting a failure (cleared by the next load that works). */
  async function showViewTiles() {
    try {
      // The store's own tiles, as useStore hands back read-only copies, which can't be posted to the tile decoder.
      const { tiles, level } = $spreadViewTiles.get();
      await showSpreadTiles(tiles, level);
      tilesError.value = null;
    } catch (failure) {
      tilesError.value = classifyError(failure);
    }
  }

  watch(
    () => JSON.stringify(request.value),
    () => {
      $spreadSummary.set(null);
      resetSpreadTiles();
      tilesError.value = null;
      cancel();
      const current = request.value;
      if (!current) return;
      void run(async (signal) => {
        const summary = await loadSpreadSummary(current.filter, current.range, signal);
        if (signal.aborted) return;
        $spreadSummary.set(summary);
        await showViewTiles();
      });
    },
    { immediate: true },
  );
  // The share card loads its own framing, at Spread's coarsest level, until it closes and the map's comes back. A new
  // year asks for nothing unless the cells load by step (see `loadsByStep`).
  watch([viewTiles, isShareOpen, spreadYear], () => {
    if ($spreadSummary.get() && !isShareOpen.value) void showViewTiles();
  });
  onScopeDispose(() => {
    $spreadSummary.set(null);
    resetSpreadTiles();
  });

  return { loading, error: computed(() => summaryError.value ?? tilesError.value) };
}
