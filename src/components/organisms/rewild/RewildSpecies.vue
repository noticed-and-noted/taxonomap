<script setup lang="ts">
/** One species up close: what it needs, who it eats, who eats it, how it has done, and what can be done about it. */
import { computed } from 'vue';
import DotTag from '~/components/atoms/DotTag.vue';
import UiIcon from '~/components/atoms/UiIcon.vue';
import WindowHeader from '~/components/molecules/WindowHeader.vue';
import QuietIconButton from '~/components/molecules/QuietIconButton.vue';
import { full, pluralise } from '~/lib/format';
import { needsOf, type Year } from '~/lib/rewild/ecology';
import { cull, CULL_COST, release, type Table } from '~/lib/rewild/game';
import { KIND_RULES } from '~/lib/rewild/kinds';
import { LAND } from '~/lib/rewild/types';
import { readinessOf, STANDING_WORDS } from '~/lib/rewild/words';
import type { Standing } from '~/lib/rewild/ecology';
import { aboutPath } from '~/lib/species/links';
import RewildSpeciesPhoto from './RewildSpeciesPhoto.vue';

const props = defineProps<{
  place: number;
  table: Table;
  year: Year;
  /** The valley at the end of every year so far. */
  history: readonly Year[];
  /** Left out where nothing can be changed any more, as in a valley being visited. */
  hand?: { money: number; standing: Standing; isChoosing: boolean } | undefined;
}>();
defineEmits<{ close: []; pick: [place: number]; move: [move: string] }>();

const species = computed(() => props.table.cast[props.place]!);
const number = computed(() => props.year.numbers[props.place]!);
const cost = computed(() => KIND_RULES[species.value.kind].cost);
const readiness = computed(() => readinessOf(species.value, props.year));
const status = computed(() => {
  if (number.value === 0) return props.hand ? readiness.value.words : 'Not here';
  return props.hand ? STANDING_WORDS[props.hand.standing] : 'Living here';
});

const needs = computed(() => {
  const wanted = needsOf(species.value);
  return LAND.filter((part) => wanted[part] > 0).map((part) => ({
    part,
    wanted: Math.round(wanted[part] * 100),
    has: Math.round(props.year.land[part] * 100),
    isMet: props.year.land[part] >= wanted[part],
  }));
});

const eatenBy = computed(() =>
  props.table.cast.flatMap(({ eats }, eater) => (eats.includes(props.place) ? [eater] : [])),
);
const helpers = computed(() =>
  props.table.cast.flatMap(({ helps }, helper) => (helps.includes(props.place) ? [helper] : [])),
);
const relations = computed(() =>
  [
    { label: 'Eats', places: species.value.eats },
    { label: 'Eaten by', places: eatenBy.value },
    { label: 'Helps', places: species.value.helps },
    { label: 'Helped by', places: helpers.value },
  ].filter(({ places }) => places.length),
);

const trend = computed(() => {
  const last = Math.max(1, props.history.length - 1);
  return props.history
    .map(({ numbers }, index) => `${((index / last) * 100).toFixed(1)},${(31 - numbers[props.place]! * 30).toFixed(1)}`)
    .join(' ');
});
const hasTrend = computed(() => props.history.some(({ numbers }) => numbers[props.place]! > 0));
</script>

<template>
  <section :aria-label="species.english">
    <WindowHeader :title="species.english">
      <template #leading>
        <QuietIconButton icon="chevron-left" label="Back to the list" @click="$emit('close')" />
      </template>
    </WindowHeader>
    <div class="space-y-4 p-4">
      <div class="flex gap-4">
        <RewildSpeciesPhoto :species="species" class="size-24" />
        <div class="min-w-0 space-y-1">
          <p class="sci-name text-muted">{{ species.scientific }}</p>
          <p>{{ species.note }}</p>
        </div>
      </div>

      <p>
        <strong class="font-medium">{{ status }}</strong>
        <span v-if="number > 0" class="text-muted tabular-nums">
          at {{ Math.round(number * 100) }}% of full numbers</span
        >
      </p>
      <div v-if="hand" class="flex flex-wrap gap-2">
        <button
          type="button"
          class="rounded-md bg-accent px-4 py-2.5 font-medium text-accent-contrast disabled:opacity-50"
          :disabled="hand.isChoosing || hand.money < cost"
          @click="$emit('move', release(place))"
        >
          {{ number > 0 ? 'Bring more' : 'Bring back' }} for £{{ cost }}k
        </button>
        <button
          v-if="number > 0"
          type="button"
          class="rounded-md border border-border px-4 py-2.5 hover:bg-surface-2 disabled:opacity-50"
          :disabled="hand.isChoosing || hand.money < CULL_COST"
          @click="$emit('move', cull(place))"
        >
          Halve them for £{{ CULL_COST }}k
        </button>
      </div>
      <p v-if="hand?.isChoosing" class="text-sm text-muted">Something below needs your answer first.</p>
      <p v-else-if="hand && hand.money < cost" class="text-sm text-muted">You have £{{ hand.money }}k.</p>

      <svg v-if="hasTrend" class="trend" viewBox="0 0 100 32" preserveAspectRatio="none" role="img">
        <title>{{ species.english }} numbers year by year</title>
        <polyline :points="trend" />
      </svg>

      <ul v-if="needs.length" class="space-y-1 text-sm">
        <li v-for="need in needs" :key="need.part" class="flex items-center gap-2">
          <UiIcon :name="need.isMet ? 'check' : 'close'" size="1rem" :class="need.isMet ? 'is-met' : 'is-missing'" />
          <span
            >Needs {{ need.part }} {{ need.wanted
            }}<span class="text-muted">, the valley has {{ need.has }}</span></span
          >
        </li>
      </ul>

      <dl class="space-y-3 text-sm">
        <div v-for="{ label, places } in relations" :key="label">
          <dt class="text-muted">{{ label }}</dt>
          <dd class="mt-1 flex flex-wrap gap-1.5">
            <button
              v-for="other in places"
              :key="other"
              type="button"
              class="relation hover:text-accent"
              @click="$emit('pick', other)"
            >
              <DotTag :dot="year.numbers[other]! > 0 ? 'var(--ramp-4)' : 'transparent'">
                {{ table.cast[other]!.english }}<span v-if="year.numbers[other] === 0">, not here</span>
              </DotTag>
            </button>
          </dd>
        </div>
      </dl>

      <p class="border-t border-border pt-3 text-sm text-muted">
        Really recorded {{ full(species.records) }} {{ pluralise(species.records, 'time') }} within
        {{ table.valley.radiusKm }} km, last in {{ species.lastYear }}.
        <a :href="aboutPath(species.key)" class="underline hover:text-accent">See it on the map</a>
        <span v-if="species.photo" class="mt-1 block text-xs"
          >Photo: {{ species.photo.credit }}, {{ species.photo.licence.toUpperCase() }}</span
        >
      </p>
    </div>
  </section>
</template>

<style scoped>
.trend {
  display: block;
  width: 100%;
  height: 3rem;
  border-bottom: 1px solid var(--border);
}

.trend polyline {
  fill: none;
  stroke: var(--ramp-4);
  stroke-width: 2px;
  vector-effect: non-scaling-stroke;
}

.is-met {
  color: var(--gain);
}

.is-missing {
  color: var(--danger);
}

.relation :deep(.dot-tag) {
  height: 1.75rem;
  color: inherit;
  font-size: 0.8125rem;
}
</style>
