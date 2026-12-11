<script setup lang="ts">
/** Map setting: whether picking a species or group in search moves the map to its records. */
import { useStore } from '@nanostores/vue';
import ToggleSwitch from '~/components/atoms/ToggleSwitch.vue';
import { $fitOnSearch, setFitOnSearch } from '~/stores/fit-search';

const isOn = useStore($fitOnSearch);
</script>

<template>
  <ToggleSwitch
    label="Go to search results"
    detail="Picking a species or group zooms out to all its records, centred where it has the most"
    :model-value="isOn"
    @update:model-value="setFitOnSearch"
  />
</template>
