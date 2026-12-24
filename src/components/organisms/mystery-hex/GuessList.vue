<script setup lang="ts">
/** The guesses made so far, with how far each was from the hexagon and which way it lies. */
import { computed } from 'vue';
import { full } from '~/lib/format';
import { directionTo, distanceKm, type Place } from '~/lib/mystery-hex/geo';
import { FOUND_WITHIN_KM } from '~/lib/mystery-hex/round';

const props = defineProps<{ guesses: readonly Place[]; centre: Place }>();

/** Distances read to the nearest 10 km: closer than that says nothing about a hexagon 90 km across. */
const ROUNDED_TO_KM = 10;

const rows = computed(() =>
  props.guesses.map((guess) => {
    const distance = distanceKm(guess, props.centre);
    return {
      isFound: distance <= FOUND_WITHIN_KM,
      distance: full(Math.round(distance / ROUNDED_TO_KM) * ROUNDED_TO_KM),
      direction: directionTo(guess, props.centre),
    };
  }),
);
</script>

<template>
  <ol class="grid gap-1.5 text-sm" aria-label="Your guesses">
    <li v-for="(row, index) in rows" :key="index" class="flex items-baseline gap-2">
      <span class="w-4 text-subtle tabular-nums">{{ index + 1 }}</span>
      <span v-if="row.isFound" class="font-medium text-gain">Found it</span>
      <span v-else>
        <span class="font-medium tabular-nums">{{ row.distance }} km</span> away, go {{ row.direction.name }}
        <span aria-hidden="true">{{ row.direction.arrow }}</span>
      </span>
    </li>
  </ol>
</template>
