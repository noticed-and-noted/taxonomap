/** Where the previewed search result can open, and whether Richness has a map of it. */
import { useStore } from '@nanostores/vue';
import { computed, onScopeDispose, ref, watch, type Ref } from 'vue';
import type { NameHit } from '~/lib/gbif';
import { isGroupRank, openingsFor, type OpeningId } from '~/lib/openings';
import { richnessGroupOf } from '~/lib/richness/groupOfTaxon';
import { debounce } from '~/lib/util/debounce';
import { $openAboutKey } from '~/stores/about';
import { $mapDestination } from '~/stores/destination';

/** Pause on a result before looking for its map, so arrowing through the list stays cheap. */
const LOOKUP_DELAY_MS = 300;

/**
 * @param hit The previewed result; null for none.
 * @param page The page the search is on.
 * @returns The `openings` in order, `hasNoRichness` once Richness turns out not to map the result, and `mainOpening`,
 * where picking any result opens it.
 */
export function useTaxonOpenings(hit: Ref<NameHit | null>, page: 'map' | 'tree' | 'about') {
  const mapDestination = useStore($mapDestination);
  const openAboutKey = useStore($openAboutKey);
  const hasNoRichness = ref(false);
  let controller: AbortController | undefined;

  // With About open on the map, a pick is the next thing to read about.
  const current = computed<OpeningId>(() => {
    if (page !== 'map') return page;
    return openAboutKey.value === null ? mapDestination.value : 'about';
  });

  const lookUp = debounce(async (wanted: NameHit) => {
    const { signal } = (controller = new AbortController());
    const group = await richnessGroupOf(wanted, signal).catch(() => null);
    if (!signal.aborted) hasNoRichness.value = group === null;
  }, LOOKUP_DELAY_MS);

  function cancel() {
    lookUp.cancel();
    controller?.abort();
  }

  watch(
    () => hit.value?.key,
    () => {
      cancel();
      hasNoRichness.value = false;
      if (hit.value && isGroupRank(hit.value.rank)) lookUp(hit.value);
    },
    { immediate: true },
  );
  onScopeDispose(cancel);

  const openings = computed(() => (hit.value ? openingsFor(hit.value.rank, current.value, !hasNoRichness.value) : []));
  const mainOpening = (picked: NameHit): OpeningId => openingsFor(picked.rank, current.value)[0]!.id;

  return { openings, hasNoRichness, mainOpening };
}
