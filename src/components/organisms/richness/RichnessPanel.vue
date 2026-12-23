<script setup lang="ts">
/** Analyse's Richness tab: what colours the map, then the groups to map or, with a hexagon picked, its details. */
import { useStore } from '@nanostores/vue';
import { computed } from 'vue';
import PanelFoot from '~/components/atoms/PanelFoot.vue';
import SegmentedControl from '~/components/atoms/SegmentedControl.vue';
import InfoTip from '~/components/molecules/InfoTip.vue';
import InlineAlert from '~/components/molecules/InlineAlert.vue';
import ListSkeleton from '~/components/molecules/ListSkeleton.vue';
import { SHEET_QUERY } from '~/lib/breakpoints';
import type { UiErrorKind } from '~/lib/gbif';
import { groupRef, type GroupCatalogue } from '~/lib/richness/catalogue';
import type { GroupName } from '~/lib/richness/groupSearch';
import type { RichnessColour } from '~/lib/richness/view';
import { $analysePanelOpen } from '~/stores/mode';
import { $richnessColour, $richnessHex, $richnessPicking, pickRichnessGroup, retryRichness } from '~/stores/richness';
import RichnessGroups from './RichnessGroups.vue';
import RichnessHexDetails from './RichnessHexDetails.vue';

const props = defineProps<{
  /** The groups and the one mapped, undefined until loaded. */
  catalogue: GroupCatalogue | undefined;
  group: GroupName | undefined;
  error: UiErrorKind | null;
}>();

const COLOURS = [
  { value: 'recorded', label: 'How well recorded' },
  { value: 'species', label: 'Species' },
] as const;

const storedColour = useStore($richnessColour);
const colour = computed({
  get: () => storedColour.value,
  set: (next: RichnessColour) => $richnessColour.set(next),
});
const hex = useStore($richnessHex);
const isPicking = useStore($richnessPicking);

const snapshotMonth = computed(
  () =>
    props.catalogue &&
    new Date(props.catalogue.index.snapshot).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' }),
);

/** Maps a group. On phones the sheet goes so the map shows it, unless it has a hexagon's details to show. */
function pick(group: number) {
  pickRichnessGroup(groupRef(props.catalogue!.table, group));
  if (!hex.value && window.matchMedia(SHEET_QUERY).matches) $analysePanelOpen.set(false);
}
</script>

<template>
  <div class="flex min-h-0 flex-1 flex-col">
    <div class="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 border-b border-border px-4 py-2">
      <span class="flex items-center gap-1 text-xs text-muted">
        Colour by
        <InfoTip label="How these maps are made">
          <span class="block">
            From GBIF records since 1990. How well recorded compares the species found in a hexagon with those likely to
            live there. Species shades where fewer or more species are likely.
          </span>
          <span class="mt-1.5 block">
            Experimental: checked against surveys of birds, plants and moths only, so read other groups with care.
          </span>
        </InfoTip>
      </span>
      <SegmentedControl v-model="colour" class="text-xs" legend="Colour the map by" :options="COLOURS" />
    </div>

    <div v-if="error" class="flex-1 p-4">
      <InlineAlert kind="unknown" @retry="retryRichness">The species groups could not be loaded.</InlineAlert>
    </div>
    <ListSkeleton
      v-else-if="!catalogue || !group"
      class="flex-1 overflow-hidden p-4"
      label="Loading species groups"
      :rows="8"
    />
    <RichnessHexDetails v-else-if="hex && !isPicking" :group="group" @pick="pick" />
    <RichnessGroups v-else :catalogue="catalogue" :selected="group.group" @pick="pick" />

    <PanelFoot v-if="snapshotMonth">GBIF records, 1990 to {{ snapshotMonth }}. Experimental.</PanelFoot>
  </div>
</template>
