<script setup lang="ts">
/** Map setting: the dots trial, every place with a record as a dot in place of the hexagons. */
import { useStore } from '@nanostores/vue';
import { computed } from 'vue';
import ToggleSwitch from '~/components/atoms/ToggleSwitch.vue';
import { $dots } from '~/stores/dots';

const DETAIL =
  'A trial, in Explore: one dot per place. Follows one group picked under What; any other filter brings the hexagons back.';

const current = useStore($dots);
const isOn = computed({ get: () => current.value, set: (isPicked) => $dots.set(isPicked) });
</script>

<template>
  <div class="px-2"><ToggleSwitch v-model="isOn" label="Dots, not hexagons" :detail="DETAIL" /></div>
</template>
