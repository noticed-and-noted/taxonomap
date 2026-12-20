<script setup lang="ts">
/**
 * Place search for the near-me panel, as the window's search band: searched as you type (usePlaceSearch), matches
 * listed under it as dense rows, to pick with the mouse or arrow keys; Enter picks the
 * highlighted match, or the first. ARIA 1.2 combobox with a listbox. Emits `picked` once a place is set; the
 * `isListing` model says while the box holds text with results shown (from the first results on), so the panel can swap its start rows for the results' foot.
 */
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue';
import ListRow from '~/components/atoms/ListRow.vue';
import SearchInput from '~/components/molecules/SearchInput.vue';
import { usePlaceSearch } from '~/composables/usePlaceSearch';
import type { Place } from '~/lib/geocode';
import { setNearLocation } from '~/stores/near';

const uniqueId = useId();
const listId = `${uniqueId}-places`;

const emit = defineEmits<{ picked: [] }>();
const isListing = defineModel<boolean>('isListing', { default: false });

const query = ref('');
const root = ref<HTMLElement>();
const { places, loading, failed, answered, search, flush, reset } = usePlaceSearch();

const open = ref(true);
const active = ref(-1);
// Listing starts once the first results arrive, so the start rows stay until then, and holds while the text lasts.
watch([query, open, places], () => {
  const hasText = open.value && query.value.trim() !== '';
  isListing.value = hasText && (isListing.value || places.value.length > 0);
});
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
  emit('picked');
}

function onInput() {
  open.value = true;
  search(query.value);
}
</script>

<template>
  <div ref="root" class="px-4">
    <form role="search" class="flex" @submit.prevent="submit">
      <label class="min-w-0 flex-1">
        <span class="sr-only">Search for a place</span>
        <SearchInput
          v-model="query"
          strip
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
    <template v-if="open && places.length">
      <ul :id="listId" role="listbox" aria-label="Places" class="-mx-2">
        <ListRow
          v-for="(place, index) in places"
          :id="`${uniqueId}-place-${index}`"
          :key="index"
          as="li"
          is-dense
          role="option"
          :aria-selected="index === active"
          :is-highlighted="index === active"
          class="cursor-pointer"
          @mousedown.prevent
          @click="pick(place)"
          @mousemove="active = index"
        >
          {{ place.name }}
          <template v-if="place.detail" #trailing>
            <span class="truncate text-xs text-subtle">{{ place.detail }}</span>
          </template>
        </ListRow>
      </ul>
    </template>
    <p v-else-if="open && answered && !loading && !failed" class="pt-3 text-sm text-muted" role="status">
      No places found.
    </p>
    <p v-if="open && failed" class="pt-3 text-sm text-muted" role="status">Place search is unavailable right now.</p>
  </div>
</template>
