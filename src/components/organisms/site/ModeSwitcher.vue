<script setup lang="ts">
/**
 * The mode switch at the header's right: a header dropdown naming the current mode, opening a menu of the three modes,
 * each with a line on what it shows. Below the rail's width it shows the mode's icon without its name; inside the phone's search bar (`isInBar`) it
 * loses its pill and the menu opens from the bar's right end.
 */
import { useStore } from '@nanostores/vue';
import { computed } from 'vue';
import HeaderDropdown from '~/components/molecules/HeaderDropdown.vue';
import { MODE_OPTIONS } from '~/lib/map-modes';
import { $mode, setMapMode, type MapMode } from '~/stores/mode';

defineProps<{ isInBar?: boolean }>();

const storedMode = useStore($mode);
const mode = computed({ get: () => storedMode.value, set: (next: MapMode) => setMapMode(next) });
const current = computed(() => MODE_OPTIONS.find((option) => option.value === mode.value)!);
</script>

<template>
  <HeaderDropdown
    v-model="mode"
    :options="MODE_OPTIONS"
    menu-id="mode-menu-list"
    align="end"
    :is-accent="!isInBar"
    :is-flat="isInBar"
    :label="`Mode: ${current.label}. Change mode`"
    data-tour="modes"
  >
    <template #trigger>
      <svg
        viewBox="0 0 24 24"
        class="size-4 max-rail:size-5"
        fill="none"
        stroke="currentColor"
        stroke-width="1.7"
        aria-hidden="true"
      >
        <path :d="current.icon" stroke-linecap="round" stroke-linejoin="round" />
      </svg>
      <span class="max-rail:hidden">{{ current.label }}</span>
    </template>
  </HeaderDropdown>
</template>
