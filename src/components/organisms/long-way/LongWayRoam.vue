<script setup lang="ts">
/** Choosing where to go: what is known of the cell being looked at, or ways to start. */
import { computed } from 'vue';
import DotTag from '~/components/atoms/DotTag.vue';
import UiIcon from '~/components/atoms/UiIcon.vue';
import { pluralise } from '~/lib/format';
import { monthName, monthOn } from '~/lib/long-way/calendar';
import type { Advice } from '~/lib/long-way/advice';
import type { Table } from '~/lib/long-way/game';
import { grid } from '~/lib/long-way/grid';
import { headingOnCanvas, projector } from '~/lib/long-way/globe';
import { canFeed, danger, dangerWord, hasKin, isUncharted, presentIn } from '~/lib/long-way/stop';
import { keepsCompany, windOn, type Trip } from '~/lib/long-way/travel';
import { WORN_OUT } from '~/lib/long-way/turn';
import type { Game } from '~/lib/long-way/types';
import LongWayShape from './LongWayShape.vue';
import LongWaySpeciesPhoto from './LongWaySpeciesPhoto.vue';

const props = defineProps<{
  game: Game;
  table: Table;
  trip: Trip | undefined;
  advice: Advice[];
  stay: Trip | undefined;
}>();
defineEmits<{ look: [cell: number]; go: [cell: number] }>();

const PHOTOS = 5;
/** Metres a second of help or hindrance worth mentioning. */
const NOTICEABLE_WIND = 1.5;

const month = computed(() => monthOn(props.table.journey, props.game.day));
const verbs = computed(() => props.table.journey.verbs);
const isStaying = computed(() => props.trip?.cell === props.game.cell);

/** The cell being looked at, in words. */
const place = computed(() => {
  const { trip, table } = props;
  if (!trip) return null;
  const foods = canFeed(table.journey, table.world, trip.cell)
    ? presentIn(table.wildlife, 'food', trip.cell, month.value)
    : [];
  return {
    name: table.world.name(trip.cell),
    foods,
    canFeed: canFeed(table.journey, table.world, trip.cell),
    isUncharted: isUncharted(table.world, trip.cell),
    danger: dangerWord(danger(table.wildlife, trip.cell, month.value)),
    hasKin: hasKin(table.wildlife, trip.cell, month.value),
  };
});

const inWords = (help: number) => {
  const word = help > 0 ? 'Tailwind' : 'Headwind';
  return `${Math.abs(help) < NOTICEABLE_WIND ? 'Crosswind' : word}, ${Math.round(Math.abs(help) * 3.6)} km/h`;
};

/** How far the wind helps on the way, and what it will be if the traveller waits a turn. */
const wind = computed(() => {
  const { trip, table, game } = props;
  const now = trip && windOn(game, table, trip);
  if (trip === undefined || now === null || now === undefined) return null;
  return { now: inWords(now), later: inWords(windOn(game, table, trip, 1)!) };
});
const isParting = computed(
  () => props.game.company > 0 && !!props.trip && !keepsCompany(props.table.journey, props.game.cell, props.trip),
);
const willWearOut = computed(() => !!props.trip && props.game.tired + props.trip.tired >= WORN_OUT);

const larderLine = computed(() => {
  if (!place.value) return '';
  const { foods, canFeed: hasFood, isUncharted: isBlank } = place.value;
  if (!hasFood) return `Nothing here for ${props.table.journey.crowd} to eat.`;
  if (foods.length) return `${foods.length} of your foods recorded here in ${monthName(month.value)}`;
  return isBlank
    ? 'Uncharted: hardly anyone has looked here.'
    : `None of your food recorded here in ${monthName(month.value)}`;
});

/** The way to a suggested cell as an arrow, with north up. */
function arrowTo(cell: number): string {
  const [from, to] = [grid()[props.game.cell]!, grid()[cell]!];
  const project = projector({ lng: from.lng, lat: from.lat, radius: 100, middle: [0, 0] });
  return `rotate(${headingOnCanvas(project, from.centre, to.centre)}rad)`;
}
</script>

<template>
  <section aria-label="Where next">
    <template v-if="trip && place">
      <h2 class="font-display text-xl first-letter:uppercase">
        {{ isStaying ? `Wait in ${place.name}` : place.name }}
      </h2>
      <p class="mt-1 flex flex-wrap gap-1.5">
        <DotTag v-if="place.canFeed">{{ place.danger }}</DotTag>
        <DotTag v-if="wind">{{ wind.now }}</DotTag>
        <DotTag v-if="place.hasKin">Others of your kind</DotTag>
        <DotTag>{{ trip.tired < 0 ? `Tiredness −${-trip.tired}` : `Tiredness +${trip.tired}` }}</DotTag>
        <DotTag v-if="trip.isPushed">Pushing on</DotTag>
        <DotTag v-if="isParting">Leaves the {{ table.journey.company!.word }}</DotTag>
      </p>
      <div class="mt-3 flex items-center gap-3">
        <span v-if="place.foods.length" class="flex -space-x-2">
          <LongWaySpeciesPhoto
            v-for="food in place.foods.slice(0, PHOTOS)"
            :key="food.key"
            :species="food"
            class="size-9 border border-surface"
          />
        </span>
        <p class="text-sm text-muted">{{ larderLine }}</p>
      </div>
      <p v-if="wind" class="mt-2 text-sm text-muted">Wind that way if you wait a turn: {{ wind.later }}.</p>
      <button
        type="button"
        class="mt-4 w-full rounded-md bg-accent px-4 py-3 font-medium text-accent-contrast"
        @click="$emit('go', trip.cell)"
      >
        {{ isStaying ? verbs.stay : verbs.move }}
        <span class="font-normal tabular-nums"
          >· {{ Math.round(trip.cost) }} energy, {{ table.journey.travelDays }}
          {{ pluralise(table.journey.travelDays, 'day') }}</span
        >
      </button>
      <p v-if="willWearOut" class="mt-2 text-sm text-danger">This would wear you out, and cost you a wound.</p>
      <p v-if="trip.cost >= game.energy" class="mt-2 text-sm text-danger">
        You don’t have the energy to get there alive.
      </p>
    </template>
    <template v-else>
      <h2 class="font-display text-xl">Where next?</h2>
      <p class="mt-1 text-sm text-muted">
        Tap an outlined hexagon; dashed ones mean pushing on. Brighter ones had more of your food recorded in
        {{ monthName(month) }}; white dots are others of your kind.
      </p>
    </template>
    <ul class="mt-3 flex flex-wrap gap-2">
      <li v-for="{ label, cell } in advice" :key="label">
        <button
          type="button"
          class="chip"
          :class="{ on: trip?.cell === cell }"
          :aria-pressed="trip?.cell === cell"
          @click="$emit('look', cell)"
        >
          <UiIcon name="arrow-up" class="size-4" :style="{ transform: arrowTo(cell) }" />
          {{ label }}
        </button>
      </li>
      <li v-if="stay">
        <button
          type="button"
          class="chip"
          :class="{ on: isStaying }"
          :aria-pressed="isStaying"
          @click="$emit('look', stay.cell)"
        >
          Wait
        </button>
      </li>
    </ul>
    <LongWayShape class="mt-4" :game="game" :journey="table.journey" />
  </section>
</template>

<style scoped>
.chip {
  display: inline-flex;
  align-items: center;
  gap: 0.375rem;
  min-height: 2.25rem;
  padding: 0 0.75rem;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  font-size: 0.875rem;
}

.chip:hover {
  background: var(--surface-2);
}

.chip.on {
  border-color: var(--accent);
  background: var(--accent-soft);
}

@media (pointer: coarse) {
  .chip {
    min-height: 2.75rem;
  }
}
</style>
