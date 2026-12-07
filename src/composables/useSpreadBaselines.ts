/**
 * Loads the species' live records each year for the heat map's bars (into `$spreadSpeciesTotals`), and what its
 * adjusted heat map and bars compare the species with: every species' records each year (into
 * `$spreadWorldTotals`) and the group's records per cell each year (into `$spreadGroupCounts`, once the species' cells
 * say which tiles to look in), each only while a setting needs it.
 */
import { useStore } from '@nanostores/vue';
import { computed, onScopeDispose, toRaw, watch, type ComputedRef } from 'vue';
import { loadCountsByYear } from '~/lib/analyse/spread';
import { allRecordsByYear, mappedRecordsByYear } from '~/lib/analyse/years';
import type { OccurrenceFilter, UiErrorKind } from '~/lib/gbif';
import type { TileId } from '~/lib/map/occGrid';
import {
  $analyseGroup,
  $analyseView,
  $analyseYears,
  $spreadHeat,
  $analyseMeasure,
  yearsIncluded,
} from '~/stores/analyse';
import { $analyseFilter } from '~/stores/map-filter';
import {
  $loadedSpreadCells,
  $spreadGroupCounts,
  $spreadLevel,
  $spreadSpeciesTotals,
  $spreadWorldTotals,
} from '~/stores/spread';
import { useLatestLoad } from './useLatestLoad';

/** What a baseline is loaded for: the species' records without years, and the years. */
interface BaselineRequest {
  filter: OccurrenceFilter;
  range: readonly [number, number];
}

/** A baseline looked up cell by cell: in the tiles the species' cells came from. */
interface CellBaselineRequest extends BaselineRequest {
  tiles: readonly TileId[];
  /** The tiles' grid level, the species' cells'. */
  level: number;
}

/**
 * Keeps Spread's baselines in step with its settings.
 * @returns `error`: why a baseline the settings need failed to load, null while none has.
 */
export function useSpreadBaselines() {
  const analyseFilter = useStore($analyseFilter);
  const view = useStore($analyseView);
  const years = useStore($analyseYears);
  const isHeat = useStore($spreadHeat);
  const adjustment = useStore($analyseMeasure);
  const group = useStore($analyseGroup);
  const spreadCells = useStore($loadedSpreadCells);

  /** The species' records in Spread, without years; null when Spread isn't showing. */
  const request = computed((): BaselineRequest | null => {
    if (view.value !== 'spread' || !analyseFilter.value) return null;
    const { year: _years, ...filter } = analyseFilter.value;
    return { filter, range: yearsIncluded(years.value) };
  });
  const heatAdjustment = computed(() => (isHeat.value ? adjustment.value : 'none'));

  const speciesTotals = keepLoaded(
    computed(() => (isHeat.value ? request.value : null)),
    (current, signal) => mappedRecordsByYear(current.filter, signal),
    (found) => $spreadSpeciesTotals.set(found),
  );
  const worldTotals = keepLoaded(
    computed(() => (heatAdjustment.value === 'world' ? request.value : null)),
    (current, signal) => allRecordsByYear(current.filter, current.range, signal),
    (found) => $spreadWorldTotals.set(found),
  );
  const groupCounts = keepLoaded(
    computed((): CellBaselineRequest | null => {
      if (heatAdjustment.value !== 'group' || !group.value || !request.value || !spreadCells.value) return null;
      const filter = { ...request.value.filter, taxonKey: group.value.key };
      // The store's own tiles, not useStore's read-only copies: they are posted to the tile decoder's worker.
      return { ...request.value, filter, tiles: toRaw(spreadCells.value).tiles, level: $spreadLevel.get() };
    }),
    (current, signal) => loadCountsByYear(current.filter, current.tiles, current.range, signal, current.level),
    (found) => $spreadGroupCounts.set(found),
  );

  const error = computed(() => speciesTotals.value ?? worldTotals.value ?? groupCounts.value);
  return { error };
}

/**
 * Loads into a store whenever the request changes, and empties it (null) while loading or with no request. A request
 * that only adds tiles keeps what is stored until its load arrives, as that still holds for the cells it covers, so
 * the map doesn't blank each time it shows new tiles.
 * @returns Why the current request's load failed; null while it loads, once loaded, and with no request.
 */
function keepLoaded<Request extends BaselineRequest, Loaded>(
  request: ComputedRef<Request | null>,
  load: (current: Request, signal: AbortSignal) => Promise<Loaded>,
  store: (loaded: Loaded | null) => void,
): ComputedRef<UiErrorKind | null> {
  const { error, run, cancel } = useLatestLoad();
  /** What the stored load was for, its tiles aside; null with nothing stored. */
  let storedFor: string | null = null;
  const withoutTiles = (current: Request) => JSON.stringify({ ...current, tiles: undefined });
  watch(
    () => JSON.stringify(request.value),
    () => {
      cancel();
      const current = request.value;
      if (!current || withoutTiles(current) !== storedFor) {
        store(null);
        storedFor = null;
      }
      if (!current) return;
      void run(async (signal) => {
        const found = await load(current, signal);
        if (signal.aborted) return;
        store(found);
        storedFor = withoutTiles(current);
      });
    },
    { immediate: true },
  );
  onScopeDispose(() => store(null));
  // A setting that no longer needs the baseline drops its failure with it.
  return computed(() => (request.value ? error.value : null));
}
