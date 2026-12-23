/** How well recorded the picked cell is. For a cell finer than the maps go, the map dashes the hexagon rated instead. */
import { onScopeDispose, shallowRef, watch, type DeepReadonly } from 'vue';
import type { Recording } from '~/lib/richness/recording';
import { ringCentre } from '~/lib/map/occGrid';
import { $ratedRing, type HexGeometry } from '~/stores/map-messages';
import { useLatestLoad } from './useLatestLoad';

/**
 * @param cell The picked cell, or null for none, which has no rating.
 * @param taxonKeys The taxa filtered to: one is rated by itself, and several have no rating between them.
 * @returns The rating: undefined while it loads or when it failed (`error`), null when there is none to give.
 */
export function useRecording(cell: () => DeepReadonly<HexGeometry> | null, taxonKeys: () => readonly number[]) {
  const { error, run, cancel } = useLatestLoad();
  const recording = shallowRef<Recording | null>();

  async function load() {
    const geometry = cell();
    const keys = taxonKeys();
    recording.value = undefined;
    $ratedRing.set(null);
    if (!geometry || keys.length > 1) {
      cancel();
      recording.value = null;
      return;
    }
    await run(async (signal) => {
      // Loaded on first use, as only this tab and Analyse need it.
      const { recordingAround } = await import('~/lib/richness/recording');
      const { ring, level } = geometry;
      const found = await recordingAround(ringCentre(ring), level, keys[0], signal);
      if (signal.aborted) return;
      recording.value = found;
      $ratedRing.set(found && found.hex.level !== level ? found.hex.ring : null);
    });
  }

  watch([() => cell()?.wkt, () => taxonKeys().join()], () => void load(), { immediate: true });
  onScopeDispose(() => $ratedRing.set(null));

  return { recording, error, reload: load };
}
