<script setup lang="ts">
/**
 * The mode switch at the header's right: a header dropdown naming the current mode, opening a menu of the three modes,
 * each with a line on what it shows and an arrow at its end. Below the rail's width the trigger shows the mode's icon without its name, and on phones the menu spans the screen.
 */
import { useStore } from '@nanostores/vue';
import { computed } from 'vue';
import HeaderDropdown from '~/components/molecules/HeaderDropdown.vue';
import { MODE_OPTIONS } from '~/lib/map-modes';
import { $mode, setMapMode, type MapMode } from '~/stores/mode';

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
    has-arrows
    is-full-width-on-phones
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
