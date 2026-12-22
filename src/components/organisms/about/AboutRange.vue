<script setup lang="ts">
/** About's Range tab: the countries with the most records, each a flight to its records, and where it was introduced. */
import { computed, ref } from 'vue';
import ListSection from '~/components/atoms/ListSection.vue';
import IntroducedRange from '~/components/organisms/species/IntroducedRange.vue';
import { countryName } from '~/lib/format';
import { speciesCharts } from '~/lib/species/charts';
import type { SpeciesData } from '~/lib/species/data';
import { flyToAboutCountry } from '~/stores/about';
import AboutBars from './AboutBars.vue';

const props = defineProps<{ data: SpeciesData }>();

const COUNTRIES_SHOWN = 8;

const countries = computed(() => speciesCharts(props.data).countries.slice(0, COUNTRIES_SHOWN));

const pickedCountry = ref<string | null>(null);

/** Flies to the picked country's records, or back out to them all once it is let go. */
function pick(country: string | null) {
  pickedCountry.value = country;
  const entry = props.data.countries.find(([code]) => countryName(code) === country);
  flyToAboutCountry(entry?.[0] ?? null);
}
</script>

<template>
  <div class="px-2 pb-4">
    <template v-if="countries.length">
      <ListSection title="Top countries" detail="pick one to fly there" heading-tag="h3" />
      <AboutBars :bars="countries" is-pickable :picked="pickedCountry" @update:picked="pick" />
    </template>
    <IntroducedRange v-if="data.distribution" class="px-2 pt-3" :distribution="data.distribution" />
  </div>
</template>
