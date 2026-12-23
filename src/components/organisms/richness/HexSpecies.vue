<script setup lang="ts">
/**
 * The species worth looking at in the picked hexagon, of the group mapped: those around it that it lacks, those not
 * recorded lately, threatened ones and new ones. Counted live from GBIF, each list as it scrolls into view.
 */
import { ref } from 'vue';
import InlineAlert from '~/components/molecules/InlineAlert.vue';
import ListSkeleton from '~/components/molecules/ListSkeleton.vue';
import { useStat } from '~/composables/useStat';
import type { OccurrenceFilter } from '~/lib/gbif';
import { loadCatalogue } from '~/lib/richness/catalogue';
import type { GroupName } from '~/lib/richness/groupSearch';
import { taxonKeysOf } from '~/lib/richness/groupTaxa';
import { hexAreaAt } from '~/lib/richness/hexArea';
import type { RichnessPoint } from '~/stores/richness';
import NearbySpecies from './NearbySpecies.vue';
import NewSpecies from './NewSpecies.vue';
import ThreatenedSpecies from './ThreatenedSpecies.vue';
import UnseenSpecies from './UnseenSpecies.vue';

const props = defineProps<{ hex: RichnessPoint; group: GroupName }>();

/** How far back the lists look at first. */
const DEFAULT_YEARS_BACK = 10;

const year = ref(new Date().getFullYear() - DEFAULT_YEARS_BACK);
const section = ref<HTMLElement>();
const {
  value: place,
  error,
  reload,
} = useStat({ section, inputs: () => JSON.stringify([props.hex, props.group.group]), load: findPlace });

/** What to ask GBIF for, or null when it has no such group or the grid doesn't reach the point. */
async function findPlace(signal: AbortSignal): Promise<{ area: OccurrenceFilter; around: string[] } | null> {
  const [lng, lat, level] = props.hex;
  const { table } = await loadCatalogue();
  const taxonKeys = await taxonKeysOf(table, props.group.group, signal);
  if (!taxonKeys) return null;
  const hexArea = hexAreaAt([lng, lat], level);
  if (!hexArea) return null;
  // The maps count no records of a species looked for and not found, and one would hide it from Nearby.
  return { area: { taxonKeys, geometry: hexArea.hexagon, presentOnly: true }, around: hexArea.around };
}
</script>

<template>
  <div ref="section">
    <InlineAlert v-if="error" class="m-4" :kind="error" @retry="reload">
      The species here could not be listed.
    </InlineAlert>
    <ListSkeleton v-else-if="place === undefined" class="p-4" :rows="3" label="Loading species" />
    <p v-else-if="place === null" class="p-4 text-sm text-muted">
      GBIF’s search has no group called {{ group.title }}, so its species can’t be listed here.
    </p>
    <template v-else>
      <NearbySpecies :area="place.area" :around="place.around" />
      <UnseenSpecies v-model:year="year" :area="place.area" />
      <ThreatenedSpecies :area="place.area" />
      <NewSpecies v-model:year="year" :area="place.area" />
      <p class="px-4 pb-4 text-xs leading-relaxed text-subtle">
        These lists count GBIF’s records as they are today, from every year.
      </p>
    </template>
  </div>
</template>
