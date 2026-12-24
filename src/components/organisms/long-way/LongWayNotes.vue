<script setup lang="ts">
/** What is real in the game, what is made up, and who the data and photos come from. */
import { computed } from 'vue';
import type { Table } from '~/lib/long-way/game';

const props = defineProps<{ table: Table }>();

const photos = computed(() => props.table.wildlife.species.filter((species) => species.photo));
</script>

<template>
  <details class="rounded-lg border border-border px-3 py-2 text-sm">
    <summary class="cursor-pointer">What is real, and what isn’t</summary>
    <div class="mt-2 space-y-2 text-muted">
      <p>
        <strong class="font-medium text-text">Real:</strong> every food and hunter on offer was recorded in or right by
        that hexagon in that month, in GBIF’s records (or, where a card says so, in another month). So were the others
        of your kind. Winds, temperatures and sea ice are monthly averages for 1990 to 2017.
      </p>
      <p>
        <strong class="font-medium text-text">Made up:</strong> who eats whom is our own list, from general natural
        history, as GBIF doesn’t record it. The energy, the tiredness, the odds, the company you keep, the daily gusts
        and everything that happens to you on the way are invented too.
      </p>
      <p>
        <strong class="font-medium text-text">Not empty, just blank:</strong> an uncharted hexagon has fewer than 100
        records of anything. That often means few people have looked, not that little lives there.
      </p>
      <p>
        Species records: GBIF.org. Weather: ERA5, containing modified Copernicus Climate Change Service information, by
        way of WeatherBench 2. Coastlines: Natural Earth.
      </p>
      <p>
        Photos from iNaturalist:
        <span v-for="species in photos" :key="species.key">
          {{ species.english }} © {{ species.photo!.credit }} ({{ species.photo!.licence.toUpperCase() }}).
        </span>
      </p>
    </div>
  </details>
</template>
