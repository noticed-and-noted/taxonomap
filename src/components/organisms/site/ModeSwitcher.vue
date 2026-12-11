<script setup lang="ts">
/**
 * The mode switch (at the header's right, and under the search on phones): a header dropdown naming the current mode,
 * opening a menu of the three modes, each with a line on what it shows.
 */
import { useStore } from '@nanostores/vue';
import { computed, useId } from 'vue';
import HeaderDropdown from '~/components/molecules/HeaderDropdown.vue';
import { MODE_OPTIONS } from '~/lib/map-modes';
import { $mode, setMapMode, type MapMode } from '~/stores/mode';

/** Unique per copy: the header and the phone row each have one. */
const menuId = useId();
const storedMode = useStore($mode);
const mode = computed({ get: () => storedMode.value, set: (next: MapMode) => setMapMode(next) });
const current = computed(() => MODE_OPTIONS.find((option) => option.value === mode.value)!);
</script>

<template>
  <HeaderDropdown
    v-model="mode"
    :options="MODE_OPTIONS"
    :menu-id="menuId"
    align="end"
    is-accent
    :label="`Mode: ${current.label}. Change mode`"
    data-tour="modes"
  >
    <template #trigger>
      <svg viewBox="0 0 24 24" class="size-4" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true">
        <path :d="current.icon" stroke-linecap="round" stroke-linejoin="round" />
      </svg>
      {{ current.label }}
    </template>
  </HeaderDropdown>
</template>
