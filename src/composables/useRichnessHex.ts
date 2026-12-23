/** How well recorded the hexagon picked in Analyse's Richness tab is, for the group mapped and the main ones. */
import { useStore } from '@nanostores/vue';
import { shallowRef, watch } from 'vue';
import type { GroupName } from '~/lib/richness/groupSearch';
import type { Recording } from '~/lib/richness/recording';
import { $richnessAttempt, $richnessHex } from '~/stores/richness';
import { useLatestLoad } from './useLatestLoad';

/**
 * @param group The group mapped, or undefined until its name is known.
 * @returns The hexagon's rating, undefined while it loads or when it failed (`error`).
 */
export function useRichnessHex(group: () => GroupName | undefined) {
  const hex = useStore($richnessHex);
  const attempt = useStore($richnessAttempt);
  const recording = shallowRef<Recording>();
  const { error, run } = useLatestLoad();

  watch(
    [hex, () => group()?.group, attempt],
    () => {
      const picked = group();
      const point = hex.value;
      recording.value = undefined;
      if (!point || !picked) return;
      const [lng, lat, level] = point;
      void run(async (signal) => {
        // Loaded on first use, as the Stats tab's is: it brings the hexagon grid's library with it.
        const { recordingIn } = await import('~/lib/richness/recording');
        const found = await recordingIn([lng, lat], level, picked, signal);
        if (!signal.aborted) recording.value = found;
      });
    },
    { immediate: true },
  );

  return { recording, error };
}
