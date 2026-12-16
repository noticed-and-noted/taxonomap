<script setup lang="ts">
/**
 * The tree's Size by and Layout choices as two header dropdowns, each naming what is picked with its icon.
 * TreeExplorer teleports them into the header's right end; compact (on phones) they show their icons alone.
 */
import { computed } from 'vue';

import HeaderDropdown, { type DropdownOption } from '~/components/molecules/HeaderDropdown.vue';

type TreeMetric = 'records' | 'species';
type TreeLayout = 'sunburst' | 'icicle';

const METRIC_OPTIONS: readonly DropdownOption<TreeMetric>[] = [
  {
    value: 'records',
    label: 'Records',
    description: 'Size groups by how often they were recorded',
    icon: 'M3 20h18M6 16v-5M11 16V6M16 16v-8',
  },
  {
    value: 'species',
    label: 'Species',
    description: 'Size groups by how many species they hold',
    icon: 'M5 19c0-8 6-14 14-14 0 8-6 14-14 14ZM5 19l7-7',
  },
];

const LAYOUT_OPTIONS: readonly DropdownOption<TreeLayout>[] = [
  {
    value: 'sunburst',
    label: 'Sunburst',
    description: 'Rings out from the centre',
    icon: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM12 3v5M21 12h-5M12 21v-5',
  },
  {
    value: 'icicle',
    label: 'Icicle',
    description: 'Rows down from the top',
    icon: 'M3 4h18v4H3zM3 8h8v6H3zM11 8h10v4H11zM3 14h5v6H3z',
  },
];

defineProps<{ isCompact?: boolean }>();

const metric = defineModel<TreeMetric>('metric', { required: true });
const layout = defineModel<TreeLayout>('layout', { required: true });

const currentMetric = computed(() => METRIC_OPTIONS.find((option) => option.value === metric.value)!);
const currentLayout = computed(() => LAYOUT_OPTIONS.find((option) => option.value === layout.value)!);
</script>

<template>
  <HeaderDropdown
    v-model="metric"
    :options="METRIC_OPTIONS"
    menu-id="tree-metric-menu-list"
    align="end"
    :label="`Size by: ${currentMetric.label}. Change what sizes the groups`"
  >
    <template #trigger>
      <svg
        viewBox="0 0 24 24"
        class="text-muted"
        :class="isCompact ? 'size-5' : 'size-4'"
        fill="none"
        stroke="currentColor"
        stroke-width="1.7"
        aria-hidden="true"
      >
        <path :d="currentMetric.icon" stroke-linecap="round" stroke-linejoin="round" />
      </svg>
      <span v-if="!isCompact">{{ currentMetric.label }}</span>
    </template>
  </HeaderDropdown>

  <HeaderDropdown
    v-model="layout"
    :options="LAYOUT_OPTIONS"
    menu-id="tree-layout-menu-list"
    align="end"
    :label="`Layout: ${currentLayout.label}. Change layout`"
  >
    <template #trigger>
      <svg
        viewBox="0 0 24 24"
        class="text-muted"
        :class="isCompact ? 'size-5' : 'size-4'"
        fill="none"
        stroke="currentColor"
        stroke-width="1.7"
        aria-hidden="true"
      >
        <path :d="currentLayout.icon" stroke-linecap="round" stroke-linejoin="round" />
      </svg>
      <span v-if="!isCompact">{{ currentLayout.label }}</span>
    </template>
  </HeaderDropdown>
</template>
