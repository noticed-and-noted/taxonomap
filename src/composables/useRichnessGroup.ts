/** The group Analyse's Richness tab maps, with the list it comes from, once that has loaded. */
import { useStore } from '@nanostores/vue';
import { computed, shallowRef, watch } from 'vue';
import { groupOf, loadCatalogue, type GroupCatalogue } from '~/lib/richness/catalogue';
import { nameOf } from '~/lib/richness/groupSearch';
import { $richnessAttempt, $richnessGroup } from '~/stores/richness';
import { useLatestLoad } from './useLatestLoad';

/**
 * @param isActive Whether the tab shows; nothing loads until it does.
 * @returns The list of groups (undefined until loaded), the group's names, and what went wrong if it didn't load.
 */
export function useRichnessGroup(isActive: () => boolean) {
  const catalogue = shallowRef<GroupCatalogue>();
  const reference = useStore($richnessGroup);
  const attempt = useStore($richnessAttempt);
  const { error, run } = useLatestLoad();

  watch(
    [isActive, attempt],
    () => {
      if (!isActive() || catalogue.value) return;
      void run(async () => {
        catalogue.value = await loadCatalogue();
      });
    },
    { immediate: true },
  );

  const group = computed(() => {
    if (!catalogue.value) return undefined;
    const { table, names } = catalogue.value;
    return nameOf(table, names, groupOf(table, reference.value));
  });

  return { catalogue, group, error };
}
