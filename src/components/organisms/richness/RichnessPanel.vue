<script setup lang="ts">
/** Analyse's Richness tab: what colours the map and the size of its hexagons, then the groups to map or, with a hexagon picked, its details. */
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
import { HEX_WIDTH_KM, pickedLevel, RICHNESS_SIZES, type RichnessColour, type RichnessSize } from '~/lib/richness/view';
import { $analysePanelOpen } from '~/stores/mode';
import {
  $richnessColour,
  $richnessHex,
  $richnessPicking,
  $richnessSize,
  pickRichnessGroup,
  retryRichness,
} from '~/stores/richness';
import RichnessGroups from './RichnessGroups.vue';
import RichnessHexDetails from './RichnessHexDetails.vue';
import RichnessZoomHint from './RichnessZoomHint.vue';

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
const SIZES = RICHNESS_SIZES.map((value) => {
  const level = pickedLevel(value);
  if (!level) return { value, label: 'Auto' };
  return { value, label: String(HEX_WIDTH_KM[level]), spokenLabel: `${HEX_WIDTH_KM[level]} km` };
});

const storedColour = useStore($richnessColour);
const colour = computed({
  get: () => storedColour.value,
  set: (next: RichnessColour) => $richnessColour.set(next),
});
const storedSize = useStore($richnessSize);
const size = computed({
  get: () => storedSize.value,
  set: (next: RichnessSize) => $richnessSize.set(next),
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
    <div class="richness-settings">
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
      <span class="flex items-center gap-1 text-xs text-muted">
        Hexagons, km
        <InfoTip label="About the hexagon width">
          Auto picks a width to suit the zoom. Smaller hexagons show more detail, but fewer of them have enough records
          to judge. Zoomed too far out for the width you pick, the map shows the next one up.
        </InfoTip>
      </span>
      <SegmentedControl v-model="size" class="text-xs tabular-nums" legend="Hexagon width" :options="SIZES" />
      <!-- On phones the open sheet covers the legend, which says so elsewhere. -->
      <RichnessZoomHint class="w-full rail:hidden" />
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

<style scoped>
/* A row for each setting: its name at the left, its control at the right, below the name where both don't fit. */
.richness-settings {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.375rem 0.75rem;
  padding: 0.5rem 1rem;
  border-bottom: 1px solid var(--border);
}
</style>
