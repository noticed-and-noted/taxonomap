<script setup lang="ts">
/** The year a hexagon's "not recorded since" and "new since" lists count from. */
import { computed } from 'vue';
import ChoiceMenu from '~/components/molecules/ChoiceMenu.vue';

const year = defineModel<number>({ required: true });

const YEARS_BACK = [1, 2, 3, 5, 10, 20, 30, 50] as const;

const thisYear = new Date().getFullYear();
const choices = YEARS_BACK.map((yearsBack) => ({ value: thisYear - yearsBack, label: String(thisYear - yearsBack) }));
const text = computed(() => String(year.value));
</script>

<template>
  <ChoiceMenu
    v-model="year"
    :label="`Year to count from: ${year}`"
    :text="text"
    heading="Since the end of"
    :choices="choices"
  />
</template>
