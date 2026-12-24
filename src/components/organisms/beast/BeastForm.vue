<script setup lang="ts">
/** Birthday Beast's start: the day and month (never the year), a place, and what happens to them. */
import { computed, ref, watch } from 'vue';
import NearPlaceSearch from '~/components/organisms/near/NearPlaceSearch.vue';
import type { CardDetails } from '~/lib/beast/words';
import { daysInMonth } from '~/lib/beast/words';
import { MONTH_NAMES } from '~/lib/format';
import type { Place } from '~/lib/geocode';

const emit = defineEmits<{ start: [details: CardDetails] }>();

/** 0 until picked. */
const day = ref(0);
const month = ref(0);
const place = ref<Place | null>(null);

const LONGEST_MONTH = 31;
const dayCount = computed(() => (month.value ? daysInMonth(month.value) : LONGEST_MONTH));
watch(dayCount, (count) => {
  if (day.value > count) day.value = 0;
});

const isReady = computed(() => day.value > 0 && month.value > 0 && place.value !== null);
const placeText = computed(() => [place.value?.name, place.value?.detail].filter(Boolean).join(', '));

function start() {
  if (!isReady.value || !place.value) return;
  const { name, lat, lng } = place.value;
  emit('start', { birthday: { day: day.value, month: month.value }, place: { name, lat, lng } });
}
</script>

<template>
  <div class="overflow-visible rounded-lg border border-border bg-surface">
    <fieldset class="px-4 pt-4 pb-5">
      <legend class="sr-only">Your birthday</legend>
      <div class="grid grid-cols-2 gap-3">
        <label class="text-sm text-muted">
          Day
          <select v-model.number="day" class="field">
            <option :value="0" disabled>Pick a day</option>
            <option v-for="number in dayCount" :key="number" :value="number">{{ number }}</option>
          </select>
        </label>
        <label class="text-sm text-muted">
          Month
          <select v-model.number="month" class="field">
            <option :value="0" disabled>Pick a month</option>
            <option v-for="(name, index) in MONTH_NAMES" :key="name" :value="index + 1">{{ name }}</option>
          </select>
        </label>
      </div>
    </fieldset>
    <div class="border-t border-border">
      <NearPlaceSearch @picked="(picked) => (place = picked)" />
      <p v-if="place" class="px-4 pt-3 text-sm text-muted" role="status">
        Looking around <strong class="font-medium text-text">{{ placeText }}</strong>
      </p>
    </div>
    <div class="px-4 pt-5 pb-4">
      <button type="button" class="hatch bg-accent text-accent-contrast" :disabled="!isReady" @click="start">
        Find my beast
      </button>
      <p class="mt-3 text-xs text-subtle">
        We never ask for the year. Your day, month and a rough area go to GBIF to search its records, and what you type
        in the place box goes to Photon, our place search. We keep none of it, and shared links leave it out.
      </p>
    </div>
  </div>
</template>

<style scoped>
.field {
  display: block;
  width: 100%;
  height: 2.75rem;
  margin-top: 0.25rem;
  padding: 0 0.625rem;
  border: 1px solid var(--border-strong);
  border-radius: var(--radius);
  background: var(--surface-2);
  color: var(--text);
  font-size: 1rem;
}
.hatch {
  width: 100%;
  height: 2.75rem;
  border-radius: var(--radius);
  font-weight: 500;
}
.hatch:disabled {
  background: var(--surface-3);
  color: var(--text-subtle);
  cursor: default;
}
</style>
