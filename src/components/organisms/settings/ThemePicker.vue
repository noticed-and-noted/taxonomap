<script setup lang="ts">
/** Dark/light picker for the map's Settings, the only theme control on phones, whose header has none. */
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import SegmentedControl from '~/components/atoms/SegmentedControl.vue';
import type { Theme } from '~/lib/basemaps';
import { currentTheme, setTheme } from '~/lib/theme';

const THEMES: { value: Theme; label: string }[] = [
  { value: 'dark', label: 'Dark' },
  { value: 'light', label: 'Light' },
];

const current = ref(currentTheme());
const theme = computed({ get: () => current.value, set: (next: Theme) => setTheme(next) });
const sync = () => (current.value = currentTheme());

onMounted(() => document.addEventListener('themechange', sync));
onBeforeUnmount(() => document.removeEventListener('themechange', sync));
</script>

<template>
  <SegmentedControl v-model="theme" legend="Theme" :options="THEMES" class="w-fit text-xs" />
</template>
