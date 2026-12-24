<script setup lang="ts">
/** Picks the town to fight for: a place search, or a tap on the last town played or a few well-recorded ones. */
import { ref, useId } from 'vue';
import SearchInput from '~/components/molecules/SearchInput.vue';
import { usePlaceSearch } from '~/composables/usePlaceSearch';
import type { Place } from '~/lib/geocode';
import { rememberedTown, RIVAL_TOWNS, type Town } from '~/lib/turf-war/towns';

defineProps<{ isDealing: boolean }>();
const emit = defineEmits<{ pick: [town: Town] }>();

const EXAMPLE_COUNT = 4;

const listId = useId();
const query = ref('');
const picked = ref('');
const { places, loading, failed, answered, search, flush, reset } = usePlaceSearch();

const lastTown = rememberedTown();
const examples = RIVAL_TOWNS.filter((town) => town.name !== lastTown?.name).slice(0, EXAMPLE_COUNT);

/** Settles on a town, clearing the search it came from. */
function pick(town: Town) {
  reset();
  picked.value = town.name;
  query.value = town.name;
  emit('pick', town);
}

/** Enter: the first match once results are in; otherwise search now. */
function submit() {
  const [first] = places.value;
  if (first && !loading.value) pick(first);
  else flush();
}

const placeKey = (place: Place) => `${place.lat},${place.lng}`;
</script>

<template>
  <div class="mx-auto max-w-xl">
    <form role="search" aria-label="Your town" @submit.prevent="submit">
      <label :for="`${listId}-input`" class="mb-2 block text-sm font-medium">Which town are you fighting for?</label>
      <SearchInput
        :id="`${listId}-input`"
        v-model="query"
        icon="place"
        class="town-search"
        :loading="loading"
        loading-label="Looking up places"
        placeholder="Search for your town"
        autocomplete="off"
        :disabled="isDealing || undefined"
        @input="search(query)"
      />
    </form>

    <ul v-if="places.length" class="mt-2 rounded-lg border border-border bg-surface p-1" aria-label="Places">
      <li v-for="place in places" :key="placeKey(place)">
        <button type="button" class="place-row" @click="pick(place)">
          <span class="truncate">{{ place.name }}</span>
          <span class="truncate text-xs text-subtle">{{ place.detail }}</span>
        </button>
      </li>
    </ul>
    <p v-else-if="answered && !loading && !failed" class="mt-3 text-sm text-muted" role="status">No places found.</p>
    <p v-if="failed" class="mt-3 text-sm text-muted" role="status">
      Place search is unavailable right now. Pick a town below instead.
    </p>

    <p v-if="isDealing" class="mt-6 text-sm text-muted" role="status">
      Rounding up the wildlife of {{ picked }}. This takes a few seconds…
    </p>
    <div v-else class="mt-4 flex flex-wrap items-center gap-2 text-sm">
      <button v-if="lastTown" type="button" class="row-action font-medium" @click="pick(lastTown)">
        {{ lastTown.name }} again
      </button>
      <span class="text-muted">{{ lastTown ? 'or try' : 'Or try' }}</span>
      <button v-for="town in examples" :key="town.name" type="button" class="row-action" @click="pick(town)">
        {{ town.name }}
      </button>
    </div>
  </div>
</template>

<style scoped>
.town-search :deep(input) {
  min-height: 2.75rem;
}

.place-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  width: 100%;
  min-height: 2.75rem;
  padding: 0 0.625rem;
  border-radius: var(--radius);
  font-size: 0.875rem;
  text-align: left;
}

.place-row:hover,
.place-row:focus-visible {
  background: var(--surface-2);
}
</style>
