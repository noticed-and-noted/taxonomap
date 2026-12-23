/** How well recorded the picked cell's surroundings are, and the hexagon that is for, which the map dashes. */
import { onScopeDispose, shallowRef, watch, type DeepReadonly } from 'vue';
import type { Recording } from '~/lib/richness/recording';
import { ringAreaKm2 } from '~/lib/map/ringArea';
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
      // Loaded on first use: it brings the hexagon grid's library with it.
      const { recordingAround } = await import('~/lib/richness/recording');
      const { ring } = geometry;
      const found = await recordingAround(ringCentre(ring), ringAreaKm2(ring), keys[0], signal);
      if (signal.aborted) return;
      recording.value = found;
      $ratedRing.set(found?.hex.ring ?? null);
    });
  }

  watch([() => cell()?.wkt, () => taxonKeys().join()], () => void load(), { immediate: true });
  onScopeDispose(() => $ratedRing.set(null));

  return { recording, error, reload: load };
}
