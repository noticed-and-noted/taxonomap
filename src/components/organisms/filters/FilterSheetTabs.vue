<script setup lang="ts">
/**
 * The phone Filters sheet's tabs: a pill for each filter group the mode offers, as on the desktop rail, with how
 * many of its filters are on, and the map settings as a quiet button at the far end.
 */
import { useStore } from '@nanostores/vue';
import { computed } from 'vue';
import PanelTabs, { type PanelTab } from '~/components/atoms/PanelTabs.vue';
import QuietIconButton from '~/components/molecules/QuietIconButton.vue';
import { $groupCounts, $visibleFilterGroups, type FilterGroupId } from '~/lib/filter-groups';

const tab = defineModel<FilterGroupId | 'settings'>({ required: true });

const groupCounts = useStore($groupCounts);
const groups = useStore($visibleFilterGroups);

const tabs = computed<PanelTab<FilterGroupId | 'settings'>[]>(() =>
  groups.value.map((group) => ({ value: group.id, label: group.label, count: groupCounts.value[group.id] || null })),
);
</script>

<template>
  <!-- With no groups to offer, the sheet is the map settings alone. -->
  <PanelTabs v-if="tabs.length" v-model="tab" class="-mx-4" :tabs="tabs" label="Filter groups" id-prefix="filters">
    <template #end>
      <QuietIconButton
        icon="sliders"
        label="Map settings"
        :is-active="tab === 'settings'"
        :aria-pressed="tab === 'settings'"
        @click="tab = 'settings'"
      />
    </template>
  </PanelTabs>
</template>
