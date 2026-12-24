<script setup lang="ts">
/** Before setting off: who travels, what it is called and what it is good at, and any run to race or pick up again. */
import { computed, ref, watch } from 'vue';
import { sentenceName } from '~/lib/long-way/encounters';
import { headline, kmToGo } from '~/lib/long-way/score';
import { JOURNEYS, journeyOf } from '~/lib/long-way/journeys';
import { MAX_NAME_LENGTH, type Ghost } from '~/lib/long-way/link';
import { GIFTS } from '~/lib/long-way/powers';
import { SHAPE_VIEW_BOX, SHAPES } from '~/lib/long-way/shapes';
import { startCell } from '~/lib/long-way/travel';
import type { Game, GiftId, JourneyId } from '~/lib/long-way/types';
import { pageOf, type Journal } from '~/stores/long-way';

const props = defineProps<{
  journeyId: JourneyId;
  isReady: boolean;
  ghost: Ghost | null;
  unfinished: Game | null;
  journal: Journal;
}>();
defineEmits<{ pick: [id: JourneyId]; start: [name: string, gift: GiftId]; resume: []; forget: [] }>();

const journey = computed(() => journeyOf(props.journeyId));
const distance = computed(() =>
  (Math.round(kmToGo(journey.value, startCell(journey.value)) / 100) * 100).toLocaleString('en-GB'),
);
const name = ref('');
const gift = ref<GiftId>('wings');
const suggest = () => (name.value = journey.value.names[Math.floor(Math.random() * journey.value.names.length)]!);
watch(() => props.journeyId, suggest, { immediate: true });
</script>

<template>
  <section aria-labelledby="long-way-title">
    <h1 id="long-way-title" class="font-display text-3xl">The Long Way</h1>
    <p class="mt-2 text-muted">
      Migrate or die trying. The food, the hunters and the winds come from real records of each place in each month.
    </p>

    <div v-if="ghost" class="mt-4 rounded-lg border border-accent bg-accent-soft p-3">
      <p class="font-medium">{{ headline(ghost.name, ghost.ending, ghost.days) }}.</p>
      <p class="text-sm text-muted">
        {{ journeyOf(ghost.journey).animal }}, {{ ghost.score.toLocaleString('en-GB') }} points. Race it through the
        same weather.
        <button type="button" class="underline hover:text-accent" @click="$emit('forget')">Play without it</button>
      </p>
    </div>
    <button
      v-else-if="unfinished"
      type="button"
      class="mt-4 w-full rounded-lg border border-border bg-surface-2 p-3 text-left hover:bg-surface-3"
      @click="$emit('resume')"
    >
      <span class="block font-medium">Carry on with {{ unfinished.name }}</span>
      <span class="text-sm text-muted">{{ journeyOf(unfinished.journey).animal }}, day {{ unfinished.day }}</span>
    </button>

    <fieldset v-if="!ghost" class="mt-5">
      <legend class="mb-2 text-sm font-medium text-muted">Choose a traveller</legend>
      <div class="grid grid-cols-3 gap-2">
        <label v-for="option in JOURNEYS" :key="option.id" class="card" :class="{ on: option.id === journeyId }">
          <input
            type="radio"
            name="long-way-traveller"
            class="sr-only"
            :value="option.id"
            :checked="option.id === journeyId"
            @change="$emit('pick', option.id)"
          />
          <svg :viewBox="SHAPE_VIEW_BOX" class="size-11" aria-hidden="true">
            <path :d="SHAPES[option.id]" fill="currentColor" />
          </svg>
          <span class="text-sm leading-tight">{{ option.animal }}</span>
          <span class="text-xs text-subtle">
            {{ option.level }}<template v-if="pageOf(journal, option.id).arrivals"> · made it</template>
          </span>
        </label>
      </div>
    </fieldset>

    <h2 class="mt-5 font-display text-xl">{{ journey.tagline }}</h2>
    <p class="mt-1 text-sm text-subtle">
      From {{ journey.from.name }} to {{ journey.to.name }}: {{ distance }} km in {{ journey.deadlineDays }} days
    </p>
    <p class="mt-2">{{ journey.intro }}</p>

    <details class="mt-4 rounded-lg border border-border px-3 py-2 text-sm">
      <summary class="cursor-pointer">How to stay alive</summary>
      <ul class="mt-2 list-disc space-y-1 pl-4 text-muted">
        <li>At each stop you can eat, rest and join others for as long as you dare, then set off.</li>
        <li>Every meal draws notice, leaves less behind and uses up the season.</li>
        <li>Too little energy and you starve. Too much and you are heavy: slower, dearer to move, easier to catch.</li>
        <li>Travel tires you. Tired animals miss meals, and worn-out ones get hurt.</li>
        <li>You can push on past your usual reach. Your company won’t follow.</li>
        <li>Three times on the way, you learn something that lasts.</li>
      </ul>
    </details>

    <form class="mt-5 space-y-4" @submit.prevent="$emit('start', name, gift)">
      <label class="block">
        <span class="mb-1 block text-sm font-medium text-muted">Name your {{ sentenceName(journey.animal) }}</span>
        <span class="flex gap-2">
          <input
            v-model="name"
            type="text"
            :maxlength="MAX_NAME_LENGTH"
            autocomplete="off"
            class="min-w-0 flex-1 rounded-md border border-border-strong bg-surface px-3 py-2"
          />
          <button
            type="button"
            class="rounded-md border border-border px-3 text-sm hover:bg-surface-2"
            @click="suggest"
          >
            Another
          </button>
        </span>
      </label>
      <fieldset>
        <legend class="mb-1 text-sm font-medium text-muted">What it is good at</legend>
        <div class="grid grid-cols-3 gap-2">
          <label v-for="option in GIFTS" :key="option.id" class="card" :class="{ on: option.id === gift }">
            <input v-model="gift" type="radio" name="long-way-gift" class="sr-only" :value="option.id" />
            <span class="text-sm font-medium">{{ option.name }}</span>
            <span class="text-xs text-muted">{{ option.note }}</span>
          </label>
        </div>
      </fieldset>
      <button
        type="submit"
        class="w-full rounded-md bg-accent px-4 py-3 font-medium text-accent-contrast disabled:opacity-60"
        :disabled="!isReady"
      >
        {{ isReady ? 'Set off' : 'Loading the world…' }}
      </button>
    </form>
  </section>
</template>

<style scoped>
.card {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.25rem;
  padding: 0.625rem 0.375rem;
  border: 1px solid var(--border);
  border-radius: var(--radius-lg);
  text-align: center;
  cursor: pointer;
}

.card:hover {
  background: var(--surface-2);
}

.card.on {
  border-color: var(--accent);
  background: var(--accent-soft);
}

.card.on svg {
  color: var(--accent);
}

.card:focus-within {
  outline: 2px solid var(--focus);
  outline-offset: 2px;
}
</style>
