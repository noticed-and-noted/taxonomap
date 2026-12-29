<script setup lang="ts">
/** Map setting: the dots trial, every place with a record as a dot in place of the hexagons, and the HDR mode on top. */
import { useStore } from '@nanostores/vue';
import { computed } from 'vue';
import ToggleSwitch from '~/components/atoms/ToggleSwitch.vue';
import { $dots } from '~/stores/dot-choice';
import { $canShowHdr, $hdr } from '~/stores/hdr';
import HdrSettings from './HdrSettings.vue';

const DETAIL =
  'A trial, in Explore: one dot per place. Follows one group picked under What; any other filter brings the hexagons back. GIS mode has them as a layer.';

const HDR_DETAIL = 'A trial, in the dark theme: dots shine brighter than white.';

const current = useStore($dots);
const isOn = computed({ get: () => current.value, set: (isPicked) => $dots.set(isPicked) });
const canShowHdr = useStore($canShowHdr);
const hdr = useStore($hdr);
const isHdr = computed({ get: () => hdr.value, set: (isPicked) => $hdr.set(isPicked) });
</script>

<template>
  <div class="px-2">
    <ToggleSwitch v-model="isOn" label="Dots, not hexagons" :detail="DETAIL" />
    <ToggleSwitch v-if="isOn && canShowHdr" v-model="isHdr" label="HDR mode" :detail="HDR_DETAIL" />
    <HdrSettings v-if="isOn && canShowHdr && isHdr" />
  </div>
</template>
