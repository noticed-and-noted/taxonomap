<script setup lang="ts">
/** How the desktop lays the tree out (phones only have Blocks): a header dropdown naming what is picked with its icon. */
import { computed } from 'vue';

import PathIcon from '~/components/atoms/PathIcon.vue';
import HeaderDropdown, { type DropdownOption } from '~/components/molecules/HeaderDropdown.vue';
import type { TreeLayout } from '~/lib/tree/groups';

const LAYOUT_OPTIONS: readonly DropdownOption<TreeLayout>[] = [
  {
    value: 'blocks',
    label: 'Blocks',
    description: 'Bigger groups, bigger blocks',
    icon: 'M4 4h16v16H4zM4 14h16M13 4v10M10 14v6',
  },
  {
    value: 'sunburst',
    label: 'Sunburst',
    description: 'Rings out from the centre',
    icon: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM12 3v5M21 12h-5M12 21v-5',
  },
];

const layout = defineModel<TreeLayout>({ required: true });

const currentLayout = computed(() => LAYOUT_OPTIONS.find((option) => option.value === layout.value)!);
</script>

<template>
  <HeaderDropdown
    v-model="layout"
    :options="LAYOUT_OPTIONS"
    menu-id="tree-layout-menu-list"
    align="end"
    :label="`Layout: ${currentLayout.label}. Change layout`"
  >
    <template #trigger>
      <PathIcon :path="currentLayout.icon" class="size-4 text-muted" />
      {{ currentLayout.label }}
    </template>
  </HeaderDropdown>
</template>
