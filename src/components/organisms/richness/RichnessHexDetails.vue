<script setup lang="ts">
/** The picked hexagon in the Richness tab: what has been found of the group there, how well recorded it is, other
 * groups, and the species worth looking at. */
import { useStore } from '@nanostores/vue';
import { computed } from 'vue';
import StatsStrip, { type StatCell } from '~/components/molecules/StatsStrip.vue';
import RecordingGroups from '~/components/organisms/stats/RecordingGroups.vue';
import RecordingSummary from '~/components/organisms/stats/RecordingSummary.vue';
import { useRichnessHex } from '~/composables/useRichnessHex';
import { compact, full } from '~/lib/format';
import type { GroupName } from '~/lib/richness/groupSearch';
import { $richnessHex, retryRichness } from '~/stores/richness';
import HexSpecies from './HexSpecies.vue';

const props = defineProps<{ group: GroupName }>();
const emit = defineEmits<{ pick: [group: number] }>();

const hex = useStore($richnessHex);
const { recording, error } = useRichnessHex(() => props.group);

const cells = computed<StatCell[]>(() => {
  const overall = recording.value?.overall;
  // A failed load has no figures to wait for.
  const missing = error.value ? '–' : null;
  // The maps hold records to the nearest few percent.
  const records = overall && (overall.records ? `~${compact(overall.records)}` : '0');
  return [
    {
      label: 'Species found',
      value: overall ? full(overall.found) : missing,
      detail: 'since 1990',
      loadingLabel: 'Counting species',
    },
    { label: 'Records', value: records ?? missing, detail: 'since 1990', loadingLabel: 'Counting records' },
  ];
});
</script>

<template>
  <!-- The results container folds the strip in a short panel, as in Explore. -->
  <div class="min-h-0 flex-1 overflow-y-auto overscroll-contain [container:results/size]">
    <StatsStrip :cells="cells" />
    <RecordingSummary
      :title="`${group.title} in this hexagon`"
      :rating="recording?.overall"
      :error="error"
      @retry="retryRichness"
    >
      <p>
        The scale compares the species found with those likely to live here. Checked against surveys of birds, plants
        and moths only.
      </p>
    </RecordingSummary>
    <RecordingGroups
      v-if="recording?.groups.length"
      class="border-t border-border"
      title="Other groups here"
      detail="Pick one to map it"
      :groups="recording.groups"
      is-pickable
      @pick="emit('pick', $event)"
    />
    <HexSpecies v-if="hex" class="border-t border-border" :hex="hex" :group="group" />
  </div>
</template>
