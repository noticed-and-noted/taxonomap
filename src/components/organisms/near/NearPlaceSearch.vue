<script setup lang="ts">
/**
 * Place search for the near-me panel: searched as you type (usePlaceSearch),
 * matches listed to pick from with the mouse or arrow keys; Enter picks the
 * highlighted match, or the first. ARIA 1.2 combobox with a listbox popup.
 */
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue';
import SearchInput from '~/components/molecules/SearchInput.vue';
import { usePlaceSearch } from '~/composables/usePlaceSearch';
import type { Place } from '~/lib/geocode';
import { setNearLocation } from '~/stores/near';

const uniqueId = useId();
const listId = `${uniqueId}-places`;

const query = ref('');
const root = ref<HTMLElement>();
const { places, loading, failed, answered, search, flush, reset } = usePlaceSearch();

const open = ref(true);
const active = ref(-1);
const activeId = computed(() => (active.value >= 0 ? `${uniqueId}-place-${active.value}` : undefined));

watch(places, () => {
  active.value = -1;
});

function close() {
  open.value = false;
}
function onOutside(event: Event) {
  if (!root.value?.contains(event.target as Node)) close();
}
function onKey(event: KeyboardEvent) {
  if (event.key === 'Escape') close();
}
onMounted(() => {
  document.addEventListener('pointerdown', onOutside);
  document.addEventListener('keydown', onKey);
});
onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', onOutside);
  document.removeEventListener('keydown', onKey);
});

/** Enter: the highlighted match, else the first once results are in; otherwise search now. */
function submit() {
  open.value = true;
  const chosen = places.value[active.value] ?? places.value[0];
  if (!loading.value && chosen) pick(chosen);
  else flush();
}

function move(delta: number) {
  const count = places.value.length;
  if (!count) return;
  open.value = true;
  active.value = (active.value + delta + count) % count;
  nextTick(() => document.getElementById(activeId.value ?? '')?.scrollIntoView({ block: 'nearest' }));
}

function onArrow(event: KeyboardEvent) {
  if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
  event.preventDefault();
  move(event.key === 'ArrowDown' ? 1 : -1);
}

function pick(place: Place) {
  setNearLocation(place.lat, place.lng);
  reset();
  query.value = place.name;
}

function onInput() {
  open.value = true;
  search(query.value);
}
</script>

<template>
  <div ref="root" class="relative">
    <form role="search" class="flex" @submit.prevent="submit">
      <label class="min-w-0 flex-1">
        <span class="sr-only">Search for a place</span>
        <SearchInput
          v-model="query"
          icon="place"
          :loading="loading"
          loading-label="Looking up places"
          enterkeyhint="search"
          placeholder="Search a place"
          autocomplete="off"
          role="combobox"
          :aria-expanded="open && places.length > 0"
          :aria-controls="listId"
          aria-autocomplete="list"
          :aria-activedescendant="activeId"
          @input="onInput"
          @focus="open = true"
          @keydown="onArrow"
        />
      </label>
    </form>
    <ul
      v-if="open && places.length"
      :id="listId"
      role="listbox"
      class="absolute inset-x-0 top-full z-20 mt-1 max-h-72 overflow-y-auto overscroll-contain rounded-md border border-border bg-surface text-sm shadow-panel"
      aria-label="Places"
    >
      <li
        v-for="(place, index) in places"
        :id="`${uniqueId}-place-${index}`"
        :key="index"
        role="option"
        :aria-selected="index === active"
        class="cursor-pointer px-3 py-2 aria-selected:bg-accent-soft"
        @mousedown.prevent
        @click="pick(place)"
        @mousemove="active = index"
      >
        <span class="block truncate text-text">{{ place.name }}</span>
        <span v-if="place.detail" class="block truncate text-xs text-muted">{{ place.detail }}</span>
      </li>
    </ul>
    <p
      v-else-if="open && answered && !loading && !failed"
      class="absolute inset-x-0 top-full z-20 mt-1 rounded-md border border-border bg-surface px-3 py-2 text-xs text-muted shadow-panel"
      role="status"
    >
      No places found.
    </p>
    <p
      v-if="open && failed"
      class="absolute inset-x-0 top-full z-20 mt-1 rounded-md border border-border bg-surface px-3 py-2 text-xs text-muted shadow-panel"
      role="status"
    >
      Place search is unavailable right now.
    </p>
  </div>
</template>
