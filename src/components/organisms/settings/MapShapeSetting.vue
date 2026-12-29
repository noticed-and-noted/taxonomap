<script setup lang="ts">
/** Map setting: whether the map is a globe or flat. */
import { useStore } from '@nanostores/vue';
import { computed } from 'vue';
import FieldRow from '~/components/atoms/FieldRow.vue';
import SegmentedControl from '~/components/atoms/SegmentedControl.vue';
import { $mapShape, MAP_SHAPES, setMapShape, type MapShape } from '~/stores/map-shape';

const LABEL = 'Map shape';
const OPTIONS = (Object.keys(MAP_SHAPES) as MapShape[]).map((value) => ({ value, label: MAP_SHAPES[value] }));

const current = useStore($mapShape);
const shape = computed({ get: () => current.value, set: setMapShape });
</script>

<template>
  <FieldRow :label="LABEL"><SegmentedControl v-model="shape" :legend="LABEL" :options="OPTIONS" /></FieldRow>
</template>
