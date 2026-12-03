/**
 * Analyse's one timeline player, shared by the open panel's controls and the floating player shown while it is
 * closed, so playing carries on as the panel opens or closes. It steps Migration's month or Spread's year, by view.
 */
import { useStore } from '@nanostores/vue';
import { computed, onScopeDispose, watch } from 'vue';
import { usePlayback } from '~/composables/usePlayback';
import { PLAYBACK_SPEEDS, wrapStep } from '~/lib/analyse/timeline';
import { MONTH_NAMES } from '~/lib/format';
import { MONTHS_IN_YEAR } from '~/lib/gbif';
import {
  $analyseMonth,
  $analysePlayback,
  $analysePlaying,
  $analyseTaxon,
  $analyseView,
  $analyseYear,
} from '~/stores/analyse';
import { $mapLoad } from '~/stores/map-messages';
import { $spreadCells, $spreadRange, $spreadTilesLoading, $spreadYear } from '~/stores/spread';

/** What the player steps through, for its buttons' labels. */
export type PlaybackUnit = 'month' | 'year';

/** The player's state and controls, as the panel passes them to its views. */
export type AnalysePlayback = ReturnType<typeof useAnalysePlayback>;

/** Plays the current view's timeline; pauses when the view or species changes. */
export function useAnalysePlayback() {
  const view = useStore($analyseView);
  const month = useStore($analyseMonth);
  const year = useStore($spreadYear);

  const unit = computed<PlaybackUnit>(() => (view.value === 'migration' ? 'month' : 'year'));
  /** The step showing: the month's name or the year. */
  const stepLabel = computed(() => (unit.value === 'month' ? MONTH_NAMES[month.value - 1]! : String(year.value)));

  /** Moves the current view on (or back) by `delta` steps, looping round. */
  function step(delta: number) {
    if ($analyseView.get() === 'migration') {
      $analyseMonth.set(wrapStep($analyseMonth.get(), delta, 1, MONTHS_IN_YEAR));
      return;
    }
    $analyseYear.set(wrapStep($spreadYear.get(), delta, ...$spreadRange.get()));
  }

  /** Migration waits for the map to draw its month; Spread for its cells, which it draws itself. */
  const isReady = () =>
    $analyseView.get() === 'migration'
      ? !$mapLoad.get().loading
      : $spreadCells.get() !== null && !$spreadTilesLoading.get();

  const { isPlaying, toggle, pause } = usePlayback(
    () => step(1),
    isReady,
    () => PLAYBACK_SPEEDS[$analysePlayback.get()].intervalMs,
  );

  watch([view, useStore($analyseTaxon)], pause);
  watch(isPlaying, (playing) => $analysePlaying.set(playing), { immediate: true });
  onScopeDispose(() => $analysePlaying.set(false));

  return { isPlaying, toggle, step, unit, stepLabel };
}
