<script setup lang="ts">
/** The basemap as a layers button at the header's right, opening a menu of Plain and Satellite. */
import { useStore } from '@nanostores/vue';
import { computed } from 'vue';
import HeaderDropdown, { type DropdownOption } from '~/components/molecules/HeaderDropdown.vue';
import { BASEMAPS, type BasemapId } from '~/lib/basemaps';
import { $basemap } from '~/stores/explorer';

const LAYERS_ICON = 'M12 3 3 8l9 5 9-5-9-5ZM3 12l9 5 9-5M3 16l9 5 9-5';

const OPTIONS: readonly DropdownOption<BasemapId>[] = [
  {
    value: 'plain',
    label: BASEMAPS.plain.label,
    description: 'Land and sea in the page’s colours',
    icon: 'M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2zM9 4v14M15 6v14',
  },
  {
    value: 'satellite',
    label: BASEMAPS.satellite.label,
    description: 'Imagery of the ground from above',
    icon: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM3.6 9h16.8M3.6 15h16.8M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18',
  },
];

const storedBasemap = useStore($basemap);
const basemap = computed({ get: () => storedBasemap.value, set: (id: BasemapId) => $basemap.set(id) });
</script>

<template>
  <HeaderDropdown
    v-model="basemap"
    :options="OPTIONS"
    menu-id="basemap-menu-list"
    :label="`Basemap: ${BASEMAPS[basemap].label}. Change basemap`"
    align="end"
  >
    <template #trigger>
      <svg
        viewBox="0 0 24 24"
        class="size-5 text-muted"
        fill="none"
        stroke="currentColor"
        stroke-width="1.7"
        aria-hidden="true"
      >
        <path :d="LAYERS_ICON" stroke-linecap="round" stroke-linejoin="round" />
      </svg>
    </template>
  </HeaderDropdown>
</template>
