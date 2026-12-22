<script setup lang="ts">
/**
 * Near me's radius, as a menu in the results band: each step with how many species it holds, counted when the menu
 * opens (one request per step, each cached by the client), and again for a new pin or filter.
 */
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import ChoiceMenu, { type MenuChoice } from '~/components/molecules/ChoiceMenu.vue';
import { RADIUS_STEPS_KM, type RadiusKm } from '~/lib/gbif';
import { speciesCountNear, type Area } from '~/lib/near/data';

const props = defineProps<{
  /** The pin, month and filters; the radius is the menu's own. */
  area: Area;
}>();
const radius = defineModel<RadiusKm>({ required: true });

/** Species per radius; a step is missing while it is counted. */
const speciesCounts = ref<Partial<Record<number, number>>>({});
let controller: AbortController | undefined;

const choices = computed<MenuChoice<RadiusKm>[]>(() =>
  RADIUS_STEPS_KM.map((radiusKm) => ({
    value: radiusKm,
    label: `${radiusKm} km`,
    count: speciesCounts.value[radiusKm] ?? null,
  })),
);

/** Counts each step's species, dropping counts for an earlier pin or filter. */
function countSpecies() {
  controller?.abort();
  const mine = new AbortController();
  controller = mine;
  for (const radiusKm of RADIUS_STEPS_KM) {
    speciesCountNear({ ...props.area, radiusKm }, mine.signal)
      .then((count) => {
        if (!mine.signal.aborted) speciesCounts.value = { ...speciesCounts.value, [radiusKm]: count };
      })
      // A step that fails keeps its shimmer; the menu still picks it.
      .catch(() => undefined);
  }
}

watch(
  () => JSON.stringify({ ...props.area, radiusKm: 0 }),
  () => {
    controller?.abort();
    speciesCounts.value = {};
  },
);
onBeforeUnmount(() => controller?.abort());
</script>

<template>
  <ChoiceMenu
    v-model="radius"
    :label="`Radius: ${radius} km`"
    :text="`${radius} km`"
    heading="Within"
    count-label="Species"
    :choices="choices"
    @open="countSpecies"
  />
</template>
