<script setup lang="ts">
/** The place being looked at on the globe: where it is, whether it suits the invader and how it stands there. */
import { computed } from 'vue';
import { yearOf } from '~/lib/patient-zero/calendar';
import { fits } from '~/lib/patient-zero/habitat';
import { countryName } from '~/lib/patient-zero/territory';
import type { Game, Table } from '~/lib/patient-zero/types';

const props = defineProps<{ table: Table; game: Game | null; place: number }>();

const land = computed(() => props.table.world.places[props.place]!);
const title = computed(() => {
  const country = countryName(land.value.country);
  return land.value.name.endsWith(country) ? land.value.name : `${land.value.name}, ${country}`;
});
const suits = computed(() => {
  const fit = fits(props.table, props.game?.traits)[props.place]!;
  if (fit === 0) return 'You can’t live here';
  return fit > 0.6 ? 'Suits you well' : 'You could scrape by';
});
const crowd = computed(() => {
  const share = props.game?.population[props.place] ?? 0;
  if (share === 0) return suits.value;
  return share > 0.6 ? 'Overrun by you' : 'You have a foothold';
});
const record = computed(() => {
  const turn = props.table.world.records[props.table.invader.id][props.place]!;
  if (turn < 0) return 'The real one has hardly been recorded here, if at all';
  return turn === 0 ? 'The real one was recorded here by 1900' : `The real one: recorded here by ${yearOf(turn)}`;
});
</script>

<template>
  <div class="place rounded-lg border border-border bg-surface px-3 py-2 text-sm" role="status">
    <p class="font-medium">{{ title }}</p>
    <p class="text-muted">{{ crowd }}. {{ land.coldest }} to {{ land.warmest }}°C, {{ land.rain }} mm of rain.</p>
    <p class="text-xs text-subtle">{{ record }}.</p>
  </div>
</template>

<style scoped>
.place {
  position: absolute;
  inset: auto auto 0.75rem 0.75rem;
  max-width: calc(100% - 1.5rem);
  pointer-events: none;
}
</style>
