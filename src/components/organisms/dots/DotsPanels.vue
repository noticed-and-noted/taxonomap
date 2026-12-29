<script setup lang="ts">
/** What a picked dot opens: a card beside it zoomed out, where places share a dot, and its records' panel close in. */
import { useStore } from '@nanostores/vue';
import { computed } from 'vue';
import { $isPlacePicked } from '~/stores/dots';
import { $selectedHex } from '~/stores/explorer';
import { $hexGeometry } from '~/stores/map-messages';
import DotCard from './DotCard.vue';
import DotPanel from './DotPanel.vue';

defineProps<{
  /** Phones: the card sits over the bottom bar. */
  hasSheets: boolean;
}>();

const picked = useStore($selectedHex);
const geometry = useStore($hexGeometry);
const isPlace = useStore($isPlacePicked);
/** A dot from a link has its square once the map is up. */
const isPicked = computed(() => picked.value !== null && geometry.value !== null);
</script>

<template>
  <DotPanel :open="isPicked && isPlace" />
  <DotCard v-if="isPicked && !isPlace" :key="picked!.join()" :is-sheet="hasSheets" />
</template>
